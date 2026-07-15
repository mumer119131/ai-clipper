import os from "os";
import path from "path";
import { mkdir } from "fs/promises";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import type { X264Preset } from "@remotion/renderer";
import { STORAGE_DIR } from "./download";
import type { Word } from "./types";

let bundled: Promise<string> | null = null;

// --- CPU/heat controls -------------------------------------------------------
// Remotion renders every frame through headless Chrome and encodes with x264;
// left unbounded it saturates all cores and cooks laptops. Cap the parallelism
// (leave headroom for the rest of the machine), use a faster x264 preset (tiny
// quality/size cost on short vertical clips, big CPU/time savings), and let the
// OS media engine encode when it can (VideoToolbox on macOS → far less heat).
// All three are overridable via env for beefier or more frugal machines.
const RENDER_CONCURRENCY = (() => {
  const env = Number(process.env.RENDER_CONCURRENCY);
  if (Number.isFinite(env) && env >= 1) return Math.floor(env);
  return Math.max(1, Math.floor((os.cpus().length || 4) / 2));
})();

const RENDER_X264_PRESET = (process.env.RENDER_X264_PRESET as X264Preset) || "faster";

// "disable" | "if-possible" | "required" — "if-possible" uses hardware encoding
// where available and silently falls back to software otherwise.
const RENDER_HW_ACCEL =
  (process.env.RENDER_HW_ACCEL as "disable" | "if-possible" | "required") || "if-possible";

/** Bundle the Remotion project once per process and reuse across renders. */
function getServeUrl(): Promise<string> {
  bundled ??= bundle({ entryPoint: path.join(process.cwd(), "remotion", "index.ts") });
  return bundled;
}

export function renderedFilePath(videoId: string, clipId: string): string {
  return path.join(STORAGE_DIR, "videos", videoId, "renders", `${clipId}.mp4`);
}

export async function renderClip(opts: {
  videoSrc: string;
  durationSec: number;
  hook: string | null;
  words: Word[];
  template: string;
  captionSize: string;
  cropTrack: unknown | null;
  outPath: string;
  onProgress?: (progress: number) => void;
}): Promise<void> {
  const { videoSrc, durationSec, hook, words, template, captionSize, cropTrack, outPath, onProgress } = opts;

  await ensureBrowser();
  const serveUrl = await getServeUrl();

  const inputProps = {
    videoSrc,
    durationSec,
    hook,
    words,
    accent: "#EC4899",
    showProgressBar: true,
    template,
    captionSize,
    cropTrack,
  };

  const composition = await selectComposition({ serveUrl, id: "Clip", inputProps });
  await mkdir(path.dirname(outPath), { recursive: true });

  let lastReported = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: outPath,
    inputProps,
    concurrency: RENDER_CONCURRENCY,
    x264Preset: RENDER_X264_PRESET,
    hardwareAcceleration: RENDER_HW_ACCEL,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 20) / 20; // report in 5% steps
      if (pct > lastReported) {
        lastReported = pct;
        onProgress?.(progress);
      }
    },
  });
}
