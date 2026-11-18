import { availableParallelism } from "node:os";
import { randomUUID } from "node:crypto";
import path from "path";
import { copyFile, mkdir, rm } from "fs/promises";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import type { X264Preset } from "@remotion/renderer";
import { STORAGE_DIR } from "./download";
import { autoRenderConcurrency } from "@/lib/generation-settings";
import type { Word } from "./types";
import { FPS, type ClipProps } from "../../../remotion/props";
import { canRenderWithFfmpeg, renderWithFfmpeg } from "./render-ffmpeg";
import { synthesizeNarration } from "./narration";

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
const CPU_THREADS = availableParallelism();
const AUTO_CONCURRENCY = autoRenderConcurrency(CPU_THREADS);

function resolveConcurrency(setting?: number): { value: number; source: string } {
  if (RENDER_CONCURRENCY_ENV != null)
    return { value: Math.min(CPU_THREADS, RENDER_CONCURRENCY_ENV), source: "env RENDER_CONCURRENCY" };
  if (setting && setting >= 1) return { value: Math.min(CPU_THREADS, Math.floor(setting)), source: "generate settings" };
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

type RenderOptions = {
  rawPath: string;
  videoSrc: string;
  durationSec: number;
  hook: string | null;
  narrationText?: string;
  splitScreen?: ClipProps["splitScreen"];
  words: Word[];
  template: ClipProps["template"];
  captionSize: ClipProps["captionSize"];
  captionColor: string;
  captionFont: ClipProps["captionFont"];
  accent: string;
  titleColor: string;
  titleBackground: string;
  titleSize: ClipProps["titleSize"];
  titlePosition?: ClipProps["titlePosition"];
  titleFont: ClipProps["titleFont"];
  cropTrack: ClipProps["cropTrack"];
  cropMode: ClipProps["cropMode"];
  cropFocus: number;
  watermark: string;
  watermarkPosition: ClipProps["watermarkPosition"];
  watermarkSize: ClipProps["watermarkSize"];
  watermarkOpacity: number;
  /** Parallel frame workers; 0/undefined = machine-based auto (unless env set). */
  concurrency?: number;
  outPath: string;
  onProgress?: (progress: number) => void;
};

/** Returns the intro length so downstream audio effects stay on the original timeline. */
export async function renderClip(opts: RenderOptions): Promise<number> {
  await mkdir(path.dirname(opts.outPath), { recursive: true });
  if (!opts.narrationText?.trim()) {
    await renderClipMedia(opts);
    return 0;
  }

  const audioSrc = path.join(path.dirname(opts.outPath), `narration-${randomUUID()}.wav`);
  try {
    const intro = await synthesizeNarration(opts.narrationText, audioSrc);
    await renderClipMedia(opts, { ...intro, audioSrc });
    return intro.frames / FPS;
  } finally {
    await rm(audioSrc, { force: true });
  }
}

async function renderClipMedia(opts: RenderOptions, narration?: ClipProps["narration"]): Promise<void> {
  const {
    videoSrc,
    durationSec,
    hook,
    words,
    template,
    captionSize,
    captionColor,
    captionFont,
    accent,
    titleColor,
    titleBackground,
    titleSize,
    titlePosition,
    titleFont,
    cropTrack,
    cropMode,
    cropFocus,
    watermark,
    watermarkPosition,
    watermarkSize,
    watermarkOpacity,
    outPath,
    onProgress,
  } = opts;

  const { value: concurrency, source: concurrencySource } = resolveConcurrency(opts.concurrency);
  const inputProps: ClipProps = {
    videoSrc,
    durationSec,
    hook,
    words,
    accent,
    captionColor,
    captionFont,
    titleColor,
    titleBackground,
    titleSize,
    titlePosition,
    titleFont,
    ...(narration && { narration }),
    splitScreen: opts.splitScreen,
    showProgressBar: true,
    template,
    captionSize,
    cropTrack,
    cropMode,
    cropFocus,
    watermark,
    watermarkPosition,
    watermarkSize,
    watermarkOpacity,
  };
  if (RENDER_HW_ACCEL !== "required" && await canRenderWithFfmpeg(template)) {
    const threads = concurrencySource === "auto" ? Math.min(CPU_THREADS, 4) : concurrency;
    const started = Date.now();
    try {
      await renderWithFfmpeg(inputProps, opts.rawPath, outPath, threads, onProgress);
      console.info(`[render] FFmpeg finished ${durationSec.toFixed(1)}s of video in ${((Date.now() - started) / 1000).toFixed(1)}s (${threads} threads)`);
      return;
    } catch (error) {
      const detail = (error as { stderr?: string }).stderr?.trim().split("\n").slice(-5).join("\n");
      console.warn("[render] FFmpeg render failed. Retrying with Remotion.", detail || (error as Error).name);
      await rm(outPath, { force: true });
      onProgress?.(0);
    }
  }

  logRenderConfigOnce(concurrency, concurrencySource);
  await ensureBrowser();
  const serveUrl = await getServeUrl();
  const chromiumOptions = RENDER_GL ? { gl: RENDER_GL } : undefined;
  const introAsset = narration ? path.basename(narration.audioSrc) : null;
  const introPublicPath = introAsset ? path.join(serveUrl, "public", introAsset) : null;
  try {
    if (narration && introAsset && introPublicPath) {
      await copyFile(narration.audioSrc, introPublicPath);
      inputProps.narration = { ...narration, audioSrc: introAsset };
    }
    const composition = await selectComposition({ serveUrl, id: "Clip", inputProps, chromiumOptions });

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
  } finally {
    if (introPublicPath) await rm(introPublicPath, { force: true });
  }
}
