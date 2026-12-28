import { availableParallelism } from "node:os";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "path";
import { copyFile, mkdir, rm } from "fs/promises";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import type { X264Preset } from "@remotion/renderer";
import { STORAGE_DIR } from "./download";
import { autoRenderConcurrency, type RenderStyle } from "@/lib/generation-settings";
import { coldOpenWindow, hasColdOpen, hasNarration, suggestColdOpen } from "@/lib/opening";
import type { Segment, Word } from "./types";
import { FPS, type ClipProps } from "../../../remotion/props";
import { canRenderWithFfmpeg, renderWithFfmpeg } from "./render-ffmpeg";
import { synthesizeNarration } from "./narration";

let bundled: Promise<string> | null = null;
const exec = promisify(execFile);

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
export function getServeUrl(): Promise<string> {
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
  videoSrc?: string;
  durationSec: number;
  hook: string | null;
  narrationText?: string;
  narrationVoice?: RenderStyle["narrationVoice"];
  coldOpen?: { start: number; length: number; rawPath?: string; cropTrack?: ClipProps["cropTrack"] };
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
  subscribeAnimation?: ClipProps["subscribeAnimation"];
  subscribeDuration?: number;
  subscribeHandle?: string;
  subscribeColor?: string;
  cropTrack: ClipProps["cropTrack"];
  cropMode: ClipProps["cropMode"];
  cropFocus: number;
  watermark: string;
  watermarkPosition: ClipProps["watermarkPosition"];
  watermarkSize: ClipProps["watermarkSize"];
  watermarkOpacity: number;
  /** Parallel frame workers; 0/undefined = machine-based auto (unless env set). */
  concurrency?: number;
  previewSeconds?: number;
  signal?: AbortSignal;
  outPath: string;
  onProgress?: (progress: number) => void;
};

export function renderStyleOptions(style: RenderStyle, clip: { title: string; hook: string | null; start: number; end: number }, segments: Segment[] = []) {
  const { opening, showTitle, captionHighlight, coldOpenStart, coldOpenLength } = style;
  const suggestion = hasColdOpen(opening) ? suggestColdOpen(segments, clip) : null;
  const hook = clip.hook?.trim() || clip.title;
  return {
    ...style,
    accent: captionHighlight,
    hook: showTitle ? (hasNarration(opening) ? clip.title : hook) : null,
    narrationText: hasNarration(opening) ? hook : undefined,
    coldOpen: hasColdOpen(opening) ? coldOpenWindow(clip.end - clip.start, coldOpenStart ?? suggestion?.start ?? null, coldOpenLength ?? suggestion?.length ?? null) : undefined,
  };
}

export async function extractRenderSegment(source: string, outPath: string, start: number, length: number, signal?: AbortSignal) {
  await exec("ffmpeg", [
    "-v", "error", "-ss", String(start), "-i", source, "-t", String(length),
    "-map", "0:v:0", "-map", "0:a:0", "-c:v", "libx264", "-preset", "ultrafast", "-threads:v", "2",
    "-c:a", "aac", outPath,
  ], { signal, timeout: 30_000, windowsHide: true });
}

/** Returns the intro length so downstream audio effects stay on the original timeline. */
export async function renderClip(opts: RenderOptions): Promise<number> {
  await mkdir(path.dirname(opts.outPath), { recursive: true });
  const opening: Pick<ClipProps, "coldOpen" | "narration"> = {};
  const temporary: string[] = [];
  try {
    if (opts.coldOpen) {
      const { start, length, rawPath } = opts.coldOpen;
      const videoSrc = rawPath ?? path.join(path.dirname(opts.outPath), `cold-open-${randomUUID()}.mp4`);
      if (!rawPath) {
        temporary.push(videoSrc);
        await extractRenderSegment(opts.rawPath, videoSrc, start, length, opts.signal);
      }
      const frames = Math.max(1, Math.round(length * FPS));
      const words = opts.words.filter((word) => word.end > start && word.start < start + length)
        .map((word) => ({ ...word, start: Math.max(0, word.start - start), end: Math.min(length, word.end - start) }));
      const track = opts.cropTrack;
      const cropTrack = opts.coldOpen.cropTrack === undefined
        ? (track && { ...track, track: track.track.map((point) => ({ ...point, t: point.t - start })) })
        : opts.coldOpen.cropTrack;
      opening.coldOpen = { videoSrc, frames, words, cropTrack };
    }
    if (opts.narrationText?.trim()) {
      const audioSrc = path.join(path.dirname(opts.outPath), `narration-${randomUUID()}.wav`);
      temporary.push(audioSrc);
      const intro = await synthesizeNarration(opts.narrationText, audioSrc, opts.narrationVoice);
      opening.narration = { ...intro, audioSrc };
    }
    await renderClipMedia(opts, opening);
    return ((opening.coldOpen?.frames ?? 0) + (opening.narration?.frames ?? 0)) / FPS;
  } finally {
    await Promise.all(temporary.map((file) => rm(file, { force: true })));
  }
}

async function renderClipMedia(opts: RenderOptions, opening: Pick<ClipProps, "narration" | "coldOpen"> = {}): Promise<void> {
  const {
    videoSrc = "",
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
    ...opening,
    splitScreen: opts.splitScreen,
    subscribeAnimation: opts.subscribeAnimation,
    subscribeDuration: opts.subscribeDuration,
    subscribeHandle: opts.subscribeHandle,
    subscribeColor: opts.subscribeColor,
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
  opts.signal?.throwIfAborted();
  if ((opts.previewSeconds || RENDER_HW_ACCEL !== "required") && await canRenderWithFfmpeg(template)) {
    const threads = opts.previewSeconds ? Math.min(2, concurrency)
      : concurrencySource === "auto" ? Math.min(CPU_THREADS, 4) : concurrency;
    const started = Date.now();
    try {
      await renderWithFfmpeg(inputProps, opts.rawPath, outPath, threads, onProgress, opts.previewSeconds, opts.signal);
      console.info(`[render] FFmpeg finished ${durationSec.toFixed(1)}s of video in ${((Date.now() - started) / 1000).toFixed(1)}s (${threads} threads)`);
      return;
    } catch (error) {
      opts.signal?.throwIfAborted();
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
  const assets: string[] = [];
  async function stageAsset(file: string) {
    const name = `clip-${randomUUID()}${path.extname(file)}`;
    const destination = path.join(serveUrl, "public", name);
    assets.push(destination);
    await copyFile(file, destination);
    return name;
  }
  const { cancelSignal, cancel } = makeCancelSignal();
  opts.signal?.addEventListener("abort", cancel, { once: true });
  try {
    if (!videoSrc) inputProps.videoSrc = await stageAsset(opts.rawPath);
    if (opening.narration) inputProps.narration = { ...opening.narration, audioSrc: await stageAsset(opening.narration.audioSrc) };
    if (opening.coldOpen) inputProps.coldOpen = { ...opening.coldOpen, videoSrc: await stageAsset(opening.coldOpen.videoSrc) };
    opts.signal?.throwIfAborted();
    const composition = await selectComposition({ serveUrl, id: "Clip", inputProps, chromiumOptions });
    opts.signal?.throwIfAborted();

    let lastReported = -1;
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: outPath,
      inputProps,
      concurrency: opts.previewSeconds ? Math.min(2, concurrency) : concurrency,
      ...(opts.previewSeconds && {
        scale: 0.5,
        frameRange: [0, Math.min(composition.durationInFrames, Math.round(opts.previewSeconds * FPS)) - 1],
      }),
      cancelSignal,
      x264Preset: RENDER_X264_PRESET,
      hardwareAcceleration: opts.previewSeconds ? "disable" : RENDER_HW_ACCEL,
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
    opts.signal?.removeEventListener("abort", cancel);
    await Promise.all(assets.map((file) => rm(file, { force: true })));
  }
}
