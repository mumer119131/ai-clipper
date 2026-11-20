import "server-only";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readdir, stat, rm } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PORTRAIT_FILTER, needsPortraitFrame } from "./portrait";
import { STORAGE_DIR } from "@/lib/pipeline/download";
import { verifyClipMedia } from "@/lib/pipeline/clip-media";
import { reuploadSource } from "./source";
const exec = promisify(execFile);
const MAX_BYTES = 300 * 1024 * 1024;
const BASE = ["--ignore-config", "--no-playlist", "--no-exec", "--no-warnings", "--socket-timeout", "30", "--retries", "3"];
export type PreparedReupload = { file: string; source: string; title: string; duration: number; width: number; height: number };

function run(command: string, args: string[], signal: AbortSignal, timeout: number, progress?: (text: string) => void) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, { signal, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeout);
    child.stdout.on("data", chunk => { const text = chunk.toString(); if (progress) { output = (output + text).slice(-64 * 1024); progress(text); } else { output += text; if (output.length > 16 * 1024 * 1024) child.kill("SIGKILL"); } });
    child.stderr.on("data", () => { /* Never expose CDN URLs, cookies, or command lines in errors. */ });
    child.on("error", () => { clearTimeout(timer); reject(Error(signal.aborted ? "Cancelled." : `${command} could not start. Check System dependencies in Settings.`)); });
    child.on("close", code => { clearTimeout(timer); if (code === 0) resolve(output); else reject(Error(signal.aborted ? "Cancelled." : command === "ffmpeg" ? "FFmpeg could not prepare this video. Check available disk space and FFmpeg in System dependencies, then retry." : "yt-dlp could not download this video. It may be private, require login, exceed 15 minutes/300 MB, or be unavailable. Check the link and update yt-dlp.")); });
  });
}
export async function prepareReupload(id: string, input: string, signal: AbortSignal, progress: (value: number) => void): Promise<PreparedReupload> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw Error("Invalid job ID.");
  const source = reuploadSource(input);
  const directory = path.join(STORAGE_DIR, "reuploads", id);
  await mkdir(directory, { recursive: true });
  // A crashed download is restarted from its own directory, never a shared path.
  for (const file of await readdir(directory)) if (file.startsWith("source.")) await rm(path.join(directory, file), { force: true });
  const rawMetadata = await run("yt-dlp", [...BASE, "--dump-single-json", "--skip-download", "--", source.url], signal, 120_000);
  let metadata;
  try { metadata = JSON.parse(rawMetadata); } catch { throw Error("yt-dlp returned invalid video information. Update the downloader and retry."); }
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw Error("No video information was found.");
  const duration = Number(metadata.duration);
  if (metadata.is_live || metadata.was_live && !duration || metadata.entries || !Number.isFinite(duration) || duration < 1 || duration > 900) throw Error("Choose a single finished video between 1 second and 15 minutes.");
  await run("yt-dlp", [...BASE, "--max-filesize", "300M", "--newline", "--progress", "--progress-template", "download:REUPLOAD:%(progress._percent_str)s", "-f", "bv*[height<=1080]+ba/b[height<=1080]", "--merge-output-format", "mp4", "-o", path.join(directory, "source.%(ext)s"), "--", source.url], signal, 30 * 60_000, text => {
    const match = /REUPLOAD:\s*([\d.]+)%/.exec(text); if (match) progress(Math.min(.8, Number(match[1]) / 100 * .8));
  });
  const candidates = (await readdir(directory)).filter(file => /^source\.(mp4|mkv|webm|mov)$/.test(file));
  if (candidates.length !== 1) throw Error("No complete video was downloaded. Photos and multi-video posts are unsupported.");
  const raw = path.join(directory, candidates[0]);
  if ((await stat(raw)).size > MAX_BYTES) throw Error("The downloaded video exceeds 300 MB.");
  const probe = JSON.parse((await exec("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", raw], { timeout: 20_000, maxBuffer: 512 * 1024, windowsHide: true })).stdout);
  const video = probe.streams?.find((s: { codec_type: string }) => s.codec_type === "video");
  if (!video?.width || !video?.height || Math.abs(Number(probe.format?.duration) - duration) > 1) throw Error("The source download is incomplete or has invalid video tracks.");
  progress(.82);
  const renders = path.join(directory, "renders"); await mkdir(renders, { recursive: true });
  const file = path.join(renders, "video.mp4");
  const audio = probe.streams.some((s: { codec_type: string }) => s.codec_type === "audio");
  await run("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", raw, ...(!audio ? ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"] : []), "-map", needsPortraitFrame(video) ? "[portrait]" : "0:v:0", "-map", audio ? "0:a:0" : "1:a:0", ...(needsPortraitFrame(video) ? ["-filter_complex_threads", "2", "-filter_complex", PORTRAIT_FILTER] : ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1"]), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-threads", "2", "-c:a", "aac", "-b:a", "128k", "-t", String(duration), "-movflags", "+faststart", file], signal, 30 * 60_000);
  if ((await stat(file)).size > MAX_BYTES) throw Error("The prepared video exceeds 300 MB.");
  await verifyClipMedia(file, duration, "Export");
  // FFmpeg applies phone-camera rotation; eligibility must use the prepared file.
  const preparedVideo = JSON.parse((await exec("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", file], { timeout: 15_000, maxBuffer: 128 * 1024, windowsHide: true })).stdout).streams?.[0];
  if (!preparedVideo?.width || !preparedVideo?.height) throw Error("The prepared video has invalid dimensions.");
  progress(1);
  return { file, source: raw, title: String(metadata.title || "Reuploaded video").slice(0, 200), duration, width: preparedVideo.width, height: preparedVideo.height };
}


/** Upgrade an older landscape export without overwriting a file already published. */
export async function makeReuploadPortrait(input: string, duration: number, signal: AbortSignal) {
  const file = path.join(path.dirname(input), `portrait-${randomUUID()}.mp4`);
  try {
    await run("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", input, "-filter_complex_threads", "2", "-filter_complex", PORTRAIT_FILTER,
      "-map", "[portrait]", "-map", "0:a:0", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-threads", "2", "-c:a", "aac", "-b:a", "128k", "-t", String(duration), "-movflags", "+faststart", file], signal, 30 * 60_000);
    if ((await stat(file)).size > MAX_BYTES) throw Error("The portrait video exceeds 300 MB.");
    await verifyClipMedia(file, duration, "Export");
    return { file, width: 1080, height: 1920, duration };
  } catch (error) { await rm(file, { force: true }); throw error; }
}
