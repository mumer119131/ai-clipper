import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir } from "fs/promises";
import path from "path";

const exec = promisify(execFile);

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
export async function downloadSegment(opts: {
  url: string;
  start: number;
  end: number;
  outPath: string;
  maxAttempts?: number;
}): Promise<void> {
  const { url, start, end, outPath, maxAttempts = 4 } = opts;
  await mkdir(path.dirname(outPath), { recursive: true });

  const args = [
    "--no-playlist",
    "--download-sections",
    `*${start.toFixed(2)}-${end.toFixed(2)}`,
    "--force-keyframes-at-cuts",
    // Retry the fragments yt-dlp itself downloads, not just our outer loop
    "--retries",
    "10",
    "--fragment-retries",
    "10",
    "-f",
    "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b",
    "--merge-output-format",
    "mp4",
    "-o",
    outPath,
    url,
  ];

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await exec("yt-dlp", args, { timeout: 15 * 60_000, maxBuffer: 16 * 1024 * 1024 });
      return;
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      if (attempt >= maxAttempts || !isTransient(message)) break;
      // Backoff gives the CDN time and forces a fresh URL extraction next try
      await sleep(2000 * attempt);
    }
  }
  throw lastError;
}
