import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, mkdtemp, rename, rm } from "fs/promises";
import path from "path";
import { createInterface } from "node:readline";
import { openRangeInputs } from "./range-input";
import { IncompleteClipMedia, verifyClipMedia } from "./clip-media";

const exec = promisify(execFile);
const CLIP_FORMAT = "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b";
const rangeConnections = Number(process.env.DOWNLOAD_RANGE_CONNECTIONS ?? 4);
const RANGE_CONNECTIONS = Number.isFinite(rangeConnections) ? Math.min(8, Math.max(1, Math.floor(rangeConnections))) : 4;

type DownloadOptions = {
  url: string;
  start: number;
  end: number;
  outPath: string;
  maxAttempts?: number;
  onProgress?: (percent: number | null) => void;
  preview?: boolean;
  signal?: AbortSignal;
};

type DownloadFormat = {
  url: string;
  protocol?: string;
  ext?: string;
  vcodec?: string;
  acodec?: string;
  http_headers?: Record<string, string>;
};

function reportProgress(command: ReturnType<typeof exec>, duration: number, report?: DownloadOptions["onProgress"]) {
  let lastPercent = -1;
  const stdout = command.child.stdout;
  const lines = stdout && createInterface({ input: stdout });
  lines?.on("line", (line) => {
    const timestamp = /^out_time_us=(\d+)$/.exec(line.trim());
    const percent = /^clipper-progress:\s*(\d+(?:\.\d+)?)%$/.exec(line.trim());
    const estimate = timestamp
      ? (Number(timestamp[1]) / 1_000_000 / duration) * 100
      : percent ? Number(percent[1]) : NaN;
    const rounded = Math.min(99, Math.floor(estimate));
    if (Number.isFinite(estimate) && rounded > lastPercent) {
      lastPercent = rounded;
      report?.(rounded);
    }
  });
  return command.finally(() => lines?.close());
}

async function downloadWithRanges({ url, start, end, outPath, onProgress }: DownloadOptions): Promise<boolean> {
  const { stdout } = await exec("yt-dlp", ["--no-playlist", "--dump-json", "-f", CLIP_FORMAT, "--", url], {
    timeout: 60_000,
    maxBuffer: 32 * 1024 * 1024,
  });
  const info: DownloadFormat & { requested_formats?: DownloadFormat[] } = JSON.parse(stdout);
  const formats = info.requested_formats ?? [info];
  const supported = formats.length <= 2 && formats.every((format) => {
    const source = new URL(format.url);
    return format.protocol === "https" && ["mp4", "m4a"].includes(format.ext ?? "") &&
      source.protocol === "https:" && source.hostname.endsWith(".googlevideo.com");
  });
  if (!supported) return false;

  const video = formats.findIndex((format) => format.vcodec && format.vcodec !== "none");
  const audio = formats.findIndex((format) => format.acodec && format.acodec !== "none");
  if (video < 0 || audio < 0) return false;

  const input = await openRangeInputs(
    formats.map((format) => ({ url: format.url, headers: format.http_headers ?? info.http_headers })),
    RANGE_CONNECTIONS,
  );
  const duration = end - start;
  try {
    const args = [
      "-y", "-hide_banner", "-loglevel", "error", "-xerror", "-progress", "pipe:1", "-nostats",
      ...input.urls.flatMap((source) => ["-ss", start.toFixed(2), "-threads", "1", "-i", source]),
      "-map", `${video}:v:0`, "-map", `${audio}:a:0`,
      "-t", duration.toFixed(2), "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-threads:v", "2", outPath,
    ];
    await reportProgress(exec("ffmpeg", args, { timeout: 15 * 60_000 }), duration, onProgress);
    if (input.failed) throw new IncompleteClipMedia("A media byte range failed during download.");
    await verifyClipMedia(outPath, duration, "Downloaded clip");
    return true;
  } finally {
    input.close();
  }
}

export const STORAGE_DIR = path.join(process.cwd(), "storage");

export function clipFilePath(videoId: string, clipId: string): string {
  return path.join(STORAGE_DIR, "videos", videoId, "clips", `${clipId}.mp4`);
}

/**
 * True if a stored path points at a finished vertical render (i.e. lives in a
 * `renders/` dir). Matches either separator so it works on Windows, where paths
 * are stored with backslashes (M:\…\renders\…mp4).
 */
export function isRenderedPath(p: string | null | undefined): boolean {
  return p != null && /[\\/]renders[\\/]/.test(p);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// YouTube's CDN intermittently returns 403 on segment downloads (expiring /
// IP-locked media URLs). yt-dlp re-extracts fresh URLs each run, so a retry
// usually clears it. Other errors (private video, geo-block) are permanent.
function isTransient(message: string): boolean {
  return /403|forbidden|fragment|unable to download|timed out|Connection reset|read error/i.test(
    message,
  );
}

/**
 * Download only the [start, end] window of the video in up-to-1080p MP4.
 * --force-keyframes-at-cuts re-encodes at the boundaries so the clip starts
 * exactly where we asked instead of at the previous keyframe.
 * Retries transient CDN 403s with backoff.
 */
export async function downloadSegment(opts: DownloadOptions): Promise<void> {
  const { outPath } = opts;
  await mkdir(path.dirname(outPath), { recursive: true });
  // Work beside the destination so a verified download can replace it atomically.
  const scratch = await mkdtemp(path.join(path.dirname(outPath), ".download-"));
  try {
    await downloadToScratch(opts, scratch);
  } finally {
    await rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}

async function downloadToScratch(opts: DownloadOptions, scratch: string) {
  const { url, start, end, outPath, maxAttempts = 4, onProgress, preview, signal } = opts;
  if (!preview && RANGE_CONNECTIONS > 1 && /^(https:\/\/)((www\.|m\.)?youtube\.com|youtu\.be)\//i.test(url)) {
    onProgress?.(null);
    const candidate = path.join(scratch, "ranges.mp4");
    try {
      if (await downloadWithRanges({ ...opts, outPath: candidate })) {
        await rename(candidate, outPath);
        return;
      }
    } catch {
      console.info("[download] Parallel range transfer unavailable. Retrying with yt-dlp.");
    }
  }

  const args = [
    "--no-playlist",
    "--download-sections",
    `*${start.toFixed(2)}-${end.toFixed(2)}`,
    "--force-keyframes-at-cuts",
    "--newline",
    "--progress",
    "--progress-template",
    "download:clipper-progress:%(progress._percent_str)s",
    "--progress-delta",
    "0.5",
    "--downloader-args",
    "ffmpeg:-xerror -progress pipe:1 -nostats",
    "--abort-on-unavailable-fragments",
    // Retry the fragments yt-dlp itself downloads, not just our outer loop
    "--retries",
    preview ? "1" : "10",
    "--fragment-retries",
    preview ? "1" : "10",
    "-f",
    preview ? "b[height<=480][ext=mp4]/b[height<=480]/b" : CLIP_FORMAT,
    "--merge-output-format",
    "mp4",
  ];

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    onProgress?.(null);
    const candidate = path.join(scratch, `segment-${attempt}.mp4`);
    const command = exec("yt-dlp", [...args, "-o", candidate, url], {
      signal, timeout: preview ? 45_000 : 15 * 60_000, maxBuffer: 16 * 1024 * 1024,
    });
    try {
      await reportProgress(command, end - start, onProgress);
      await verifyClipMedia(candidate, end - start, "Downloaded clip");
      await rename(candidate, outPath);
      return;
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      if (attempt >= maxAttempts || (!(err instanceof IncompleteClipMedia) && !isTransient(message))) break;
    }
    // Backoff gives the CDN time and forces a fresh URL extraction next try.
    onProgress?.(null);
    await sleep(2000 * attempt);
  }
  throw lastError;
}
