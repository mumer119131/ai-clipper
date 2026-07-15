import os from "os";
import path from "path";
import { mkdir } from "fs/promises";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import type { X264Preset } from "@remotion/renderer";
import { STORAGE_DIR } from "./download";
import { autoRenderConcurrency } from "@/lib/generation-settings";
import type { Word } from "./types";

let bundled: Promise<string> | null = null;

// --- CPU/heat controls -------------------------------------------------------
// Remotion renders every frame through headless Chrome and encodes with x264;
// left unbounded it saturates all cores and cooks laptops. So by default we run
// only a few parallel frame workers (leaving most of the CPU idle), use a faster
// x264 preset (tiny quality/size cost on short clips, big CPU savings), and let
// the OS media engine encode when it can (VideoToolbox on macOS → far less heat).
// All overridable via env for beefier or more frugal machines.
//
// Concurrency (parallel frame workers per render) is resolved per render:
//   env RENDER_CONCURRENCY (deploy override) → the generate-screen slider →
//   the gentle machine-based auto default. Clips still render one at a time;
//   this only bounds parallelism *within* a render.
const RENDER_CONCURRENCY_ENV = (() => {
  const env = Number(process.env.RENDER_CONCURRENCY);
  return Number.isFinite(env) && env >= 1 ? Math.floor(env) : null;
})();
const AUTO_CONCURRENCY = autoRenderConcurrency(os.cpus().length);

function resolveConcurrency(setting?: number): { value: number; source: string } {
  if (RENDER_CONCURRENCY_ENV != null)
    return { value: RENDER_CONCURRENCY_ENV, source: "env RENDER_CONCURRENCY" };
  if (setting && setting >= 1) return { value: Math.floor(setting), source: "generate settings" };
  return { value: AUTO_CONCURRENCY, source: "auto" };
}

const RENDER_X264_PRESET = (process.env.RENDER_X264_PRESET as X264Preset) || "faster";

// "disable" | "if-possible" | "required" — "if-possible" uses the GPU encoder
// where available (h264_videotoolbox on macOS, h264_nvenc on NVIDIA) and falls
// back to software otherwise. Set "required" to force it and fail loudly if no
// GPU encoder exists (useful to confirm the GPU is actually being used).
const RENDER_HW_ACCEL =
  (process.env.RENDER_HW_ACCEL as "disable" | "if-possible" | "required") || "if-possible";

// GPU backend for the frame-compositing step (headless Chrome). Left unset by
// default (Remotion picks a safe software backend that works everywhere). On a
// machine with a real GPU, set RENDER_GL=angle to composite on the GPU. Only
// helps somewhat — DOM/CSS frames still rasterize largely on the CPU.
type GlRenderer = "swangle" | "angle" | "egl" | "swiftshader" | "vulkan" | "angle-egl";
const RENDER_GL = (process.env.RENDER_GL as GlRenderer) || undefined;

/** Bundle the Remotion project once per process and reuse across renders. */
function getServeUrl(): Promise<string> {
  bundled ??= bundle({ entryPoint: path.join(process.cwd(), "remotion", "index.ts") });
  return bundled;
}

// The GPU encoder Remotion targets per platform (see @remotion/renderer's
// get-codec-name: darwin→VideoToolbox, linux/win→NVENC). Only used for logging.
const PLATFORM_GPU_ENCODER =
  process.platform === "darwin"
    ? "h264_videotoolbox (Apple media engine)"
    : process.platform === "linux" || process.platform === "win32"
      ? "h264_nvenc (NVIDIA GPU)"
      : "no GPU encoder on this platform";

let configLogged = false;
/** Print the effective render settings once, so it's clear GPU vs CPU is used. */
function logRenderConfigOnce(concurrency: number, concurrencySource: string): void {
  if (configLogged) return;
  configLogged = true;

  let encode: string;
  if (RENDER_HW_ACCEL === "disable") {
    encode = "software x264 (GPU disabled via RENDER_HW_ACCEL)";
  } else if (RENDER_HW_ACCEL === "required") {
    encode = `GPU forced → ${PLATFORM_GPU_ENCODER} (render errors if unavailable)`;
  } else {
    encode =
      `GPU if available → ${PLATFORM_GPU_ENCODER}, else software x264. ` +
      `Set RENDER_HW_ACCEL=required to force + confirm the GPU is used`;
  }

  console.log(
    `[render] concurrency=${concurrency} (${concurrencySource}) · ` +
      `x264Preset=${RENDER_X264_PRESET} · compositing gl=${RENDER_GL ?? "default"}`,
  );
  console.log(`[render] encode: ${encode}`);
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
  cropMode: string;
  watermark: string;
  watermarkPosition: string;
  watermarkSize: string;
  watermarkOpacity: number;
  /** Parallel frame workers; 0/undefined = machine-based auto (unless env set). */
  concurrency?: number;
  outPath: string;
  onProgress?: (progress: number) => void;
}): Promise<void> {
  const {
    videoSrc,
    durationSec,
    hook,
    words,
    template,
    captionSize,
    cropTrack,
    cropMode,
    watermark,
    watermarkPosition,
    watermarkSize,
    watermarkOpacity,
    outPath,
    onProgress,
  } = opts;

  const { value: concurrency, source: concurrencySource } = resolveConcurrency(opts.concurrency);
  logRenderConfigOnce(concurrency, concurrencySource);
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
    cropMode,
    watermark,
    watermarkPosition,
    watermarkSize,
    watermarkOpacity,
  };

  const chromiumOptions = RENDER_GL ? { gl: RENDER_GL } : undefined;
  const composition = await selectComposition({ serveUrl, id: "Clip", inputProps, chromiumOptions });
  await mkdir(path.dirname(outPath), { recursive: true });

  let lastReported = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: outPath,
    inputProps,
    concurrency,
    x264Preset: RENDER_X264_PRESET,
    hardwareAcceleration: RENDER_HW_ACCEL,
    chromiumOptions,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 20) / 20; // report in 5% steps
      if (pct > lastReported) {
        lastReported = pct;
        onProgress?.(progress);
      }
    },
  });
}
