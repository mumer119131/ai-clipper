/** Per-video generation options chosen on the generate screen. */

export const CAPTION_TEMPLATES = ["bold", "boxed", "minimal", "pop", "neon", "gradient"] as const;
export type CaptionTemplate = (typeof CAPTION_TEMPLATES)[number];

export const CAPTION_SIZES = ["sm", "md", "lg"] as const;
export type CaptionSize = (typeof CAPTION_SIZES)[number];

export const WATERMARK_POSITIONS = [
  "bottom-right",
  "bottom-left",
  "top-right",
  "top-left",
] as const;
export type WatermarkPosition = (typeof WATERMARK_POSITIONS)[number];

export const WATERMARK_SIZES = ["sm", "md", "lg"] as const;
export type WatermarkSize = (typeof WATERMARK_SIZES)[number];

// How the wide source is fit into the 9:16 frame:
//  fill = center-crop to fill · face = pan-crop to follow the speaker ·
//  blur = fit the full width with a blurred background filling top/bottom.
export const CROP_MODES = ["fill", "face", "blur"] as const;
export type CropMode = (typeof CROP_MODES)[number];

export const WATERMARK_MAX_LEN = 40;
export const WATERMARK_OPACITY_BOUNDS = { min: 0.2, max: 1 } as const;

export type GenerationSettings = {
  /** Desired clip length window in seconds. */
  minLength: number;
  maxLength: number;
  /** Fixed number of clips, or "auto" to let the AI decide (scales with length). */
  clipCount: number | "auto";
  template: CaptionTemplate;
  captionSize: CaptionSize;
  /** How the wide source is fit into the vertical frame. */
  cropMode: CropMode;
  /** Parallel frame workers per render. 0 = auto (machine-based, gentle). */
  renderConcurrency: number;
  /** Background music: "none", "random", or a track filename from storage/music/. */
  music: string;
  /** Let the AI place meme sound effects at moments within each clip. */
  soundEffects: boolean;
  /** "api" = call the configured provider; "self" = paste into your own AI (no cost). */
  clipFinder: "api" | "self";
  /** Small channel-handle watermark burned into every clip. Empty = off. */
  watermark: string;
  watermarkPosition: WatermarkPosition;
  watermarkSize: WatermarkSize;
  /** Watermark opacity, 0.2–1. */
  watermarkOpacity: number;
};

export const DEFAULT_SETTINGS: GenerationSettings = {
  minLength: 30,
  maxLength: 90,
  clipCount: "auto",
  template: "bold",
  captionSize: "md",
  cropMode: "face",
  renderConcurrency: 0,
  music: "none",
  soundEffects: true,
  clipFinder: "api",
  watermark: "",
  watermarkPosition: "bottom-right",
  watermarkSize: "sm",
  watermarkOpacity: 0.6,
};

export const LENGTH_BOUNDS = { min: 15, max: 180 } as const;
export const COUNT_BOUNDS = { min: 1, max: 10 } as const;
export const RENDER_CONCURRENCY_MAX = 64;

/**
 * Gentle default number of parallel frame workers for a machine with `threads`
 * CPU threads — ~a quarter of them (1–4), so a render never pins the whole CPU.
 * Shared by the renderer and the UI slider so they agree on "Auto".
 */
export function autoRenderConcurrency(threads: number): number {
  return Math.max(1, Math.min(4, Math.floor((threads || 4) / 4)));
}

/** Parse settings JSON from the DB, tolerating missing/legacy fields. */
export function parseSettings(json: string | null | undefined): GenerationSettings {
  if (!json) return DEFAULT_SETTINGS;
  try {
    const raw = JSON.parse(json) as Partial<GenerationSettings>;
    const minLength = clamp(Number(raw.minLength) || DEFAULT_SETTINGS.minLength, LENGTH_BOUNDS.min, LENGTH_BOUNDS.max);
    const maxLength = clamp(Number(raw.maxLength) || DEFAULT_SETTINGS.maxLength, minLength, LENGTH_BOUNDS.max);
    const clipCount =
      raw.clipCount === "auto" || raw.clipCount == null
        ? ("auto" as const)
        : clamp(Math.round(Number(raw.clipCount)), COUNT_BOUNDS.min, COUNT_BOUNDS.max);
    return {
      minLength,
      maxLength,
      clipCount,
      template: CAPTION_TEMPLATES.includes(raw.template as CaptionTemplate)
        ? (raw.template as CaptionTemplate)
        : DEFAULT_SETTINGS.template,
      captionSize: CAPTION_SIZES.includes(raw.captionSize as CaptionSize)
        ? (raw.captionSize as CaptionSize)
        : DEFAULT_SETTINGS.captionSize,
      // cropMode superseded the old smartCrop boolean — migrate legacy values
      cropMode: CROP_MODES.includes(raw.cropMode as CropMode)
        ? (raw.cropMode as CropMode)
        : typeof (raw as { smartCrop?: unknown }).smartCrop === "boolean"
          ? (raw as { smartCrop?: boolean }).smartCrop
            ? "face"
            : "fill"
          : DEFAULT_SETTINGS.cropMode,
      renderConcurrency: Number.isFinite(Number(raw.renderConcurrency))
        ? clamp(Math.round(Number(raw.renderConcurrency)), 0, RENDER_CONCURRENCY_MAX)
        : DEFAULT_SETTINGS.renderConcurrency,
      // basename-guard any specific filename; sentinels pass through
      music:
        typeof raw.music === "string" && raw.music
          ? raw.music === "none" || raw.music === "random"
            ? raw.music
            : raw.music.replace(/^.*[\\/]/, "")
          : DEFAULT_SETTINGS.music,
      soundEffects:
        typeof raw.soundEffects === "boolean" ? raw.soundEffects : DEFAULT_SETTINGS.soundEffects,
      clipFinder: raw.clipFinder === "self" ? "self" : "api",
      watermark:
        typeof raw.watermark === "string"
          ? raw.watermark.trim().slice(0, WATERMARK_MAX_LEN)
          : DEFAULT_SETTINGS.watermark,
      watermarkPosition: WATERMARK_POSITIONS.includes(raw.watermarkPosition as WatermarkPosition)
        ? (raw.watermarkPosition as WatermarkPosition)
        : DEFAULT_SETTINGS.watermarkPosition,
      watermarkSize: WATERMARK_SIZES.includes(raw.watermarkSize as WatermarkSize)
        ? (raw.watermarkSize as WatermarkSize)
        : DEFAULT_SETTINGS.watermarkSize,
      watermarkOpacity: clamp(
        Number(raw.watermarkOpacity) || DEFAULT_SETTINGS.watermarkOpacity,
        WATERMARK_OPACITY_BOUNDS.min,
        WATERMARK_OPACITY_BOUNDS.max,
      ),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * The render-time visual style — the subset a clip can override individually
 * (edit one rendered clip without touching the rest of the video).
 */
export type RenderStyle = Pick<
  GenerationSettings,
  | "template"
  | "captionSize"
  | "cropMode"
  | "music"
  | "watermark"
  | "watermarkPosition"
  | "watermarkSize"
  | "watermarkOpacity"
>;

export function pickRenderStyle(s: GenerationSettings): RenderStyle {
  return {
    template: s.template,
    captionSize: s.captionSize,
    cropMode: s.cropMode,
    music: s.music,
    watermark: s.watermark,
    watermarkPosition: s.watermarkPosition,
    watermarkSize: s.watermarkSize,
    watermarkOpacity: s.watermarkOpacity,
  };
}

/**
 * Resolve the settings a specific clip renders with: the video's settings, with
 * any per-clip style override merged on top and re-validated. `overrideJson` is
 * the clip's stored RenderStyle (or null to just use the video's).
 */
export function effectiveClipSettings(
  base: GenerationSettings,
  overrideJson: string | null | undefined,
): GenerationSettings {
  if (!overrideJson) return base;
  let override: Partial<RenderStyle>;
  try {
    override = JSON.parse(overrideJson);
  } catch {
    return base;
  }
  // Re-run through parseSettings so the merged result is clamped/whitelisted.
  return parseSettings(JSON.stringify({ ...base, ...override }));
}
