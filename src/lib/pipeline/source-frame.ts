import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
export async function sourceFrame(source: string, seek: number, signal?: AbortSignal) {
  const { stdout } = await exec("ffmpeg", [
    "-v", "error", "-ss", String(seek), "-i", source,
    "-map", "0:v:0", "-vf", "scale='if(gt(sar,0),max(2,trunc(iw*sar/2)*2),iw)':ih,setsar=1,scale='min(960,iw)':-2",
    "-frames:v", "1", "-an", "-c:v", "mjpeg", "-threads:v", "1", "-q:v", "3", "-f", "image2pipe", "pipe:1",
  ], { signal, timeout: 12_000, maxBuffer: 3 * 1024 * 1024, encoding: "buffer", windowsHide: true });
  if (!stdout.length) throw new Error("No frame at sample time");
  return new Response(new Uint8Array(stdout), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" } });
}

export async function youtubeSourceFrame(id: string, start: number, end: number, signal: AbortSignal) {
  if (!/^[\w-]{11}$/.test(id)) throw new Error("Missing YouTube source");
  const scratch = await mkdtemp(path.join(tmpdir(), "ai-clipper-frame-"));
  try {
    // A still only needs video. Keep the container chosen by yt-dlp and use
    // a relative output name so yt-dlp/FFmpeg don't have to parse a drive path.
    await exec("yt-dlp", [
      "--no-playlist", "--no-simulate", "--download-sections", `*${start.toFixed(3)}-${end.toFixed(3)}`,
      "--force-keyframes-at-cuts", "--retries", "1", "--fragment-retries", "1",
      "-f", "bv[height<=480][ext=mp4]/bv[height<=480]/bv*[height<=480]/bv*",
      "-o", "sample.%(ext)s", "--", `https://www.youtube.com/watch?v=${id}`,
    ], { cwd: scratch, signal, timeout: 45_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true });
    const samples = await readdir(scratch, { withFileTypes: true });
    const sample = samples.find(file => file.isFile() && /^sample\.(?:mp4|webm|mkv)$/i.test(file.name));
    if (!sample) throw new Error("No downloaded frame sample");
    return await sourceFrame(path.join(scratch, sample.name), 0, signal);
  } finally {
    await rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}

export function sourceFrameFailure(error: unknown, signal: AbortSignal) {
  if (signal.aborted) return new Response(null, { status: 499 });
  const failure = error as { code?: string; killed?: boolean; stderr?: Buffer | string; message?: string } | null;
  // Match tool diagnostics without exposing signed URLs, cookies, or local paths.
  const detail = String(failure?.stderr || failure?.message || "");
  let message = "Could not extract a reference frame. Try another frame or use a reference image.";
  if (failure?.code === "ENOENT" || /ffmpeg (?:not found|is not installed)/i.test(detail)) {
    message = "The frame needs yt-dlp and FFmpeg. Check System dependencies in Settings.";
  } else if (failure?.killed || /timed? out/i.test(detail)) {
    message = "The frame request timed out. Try again or use a reference image.";
  } else if (/private video|sign in|not available|403|requested format/i.test(detail)) {
    message = "YouTube did not provide a playable stream. Update the downloader in the launcher, or use a reference image.";
  }
  return Response.json({ error: message }, { status: 502 });
}
