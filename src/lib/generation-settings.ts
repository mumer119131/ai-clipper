import { SUBSCRIBE_ANIMATIONS, type SubscribeAnimation } from "./subscribe-animation";
import { parseClipFont, type ClipFont } from "./clip-fonts";
import { FACECAM_SHARE, parseSplitScreen, type SplitScreen } from "./split-screen";
import { DEFAULT_NARRATION_VOICE, parseNarrationVoice, type NarrationVoice } from "./narration-voices";

/** Per-video generation options chosen on the generate screen. */

export const CAPTION_TEMPLATES = ["bold", "boxed", "minimal", "pop", "neon", "gradient"] as const;
export type CaptionTemplate = (typeof CAPTION_TEMPLATES)[number];

export const CAPTION_SIZES = ["sm", "md", "lg"] as const;
export type CaptionSize = (typeof CAPTION_SIZES)[number];

export const TITLE_FONT_SIZE = { sm: 44, md: 56, lg: 68 };

export const TITLE_POSITIONS = ["top", "middle", "bottom", "seam"] as const;
export const OPENING_MODES = ["direct", "cold-open", "narration", "cold-open-narration"] as const;
export type OpeningMode = (typeof OPENING_MODES)[number];
export type TitlePosition = (typeof TITLE_POSITIONS)[number];
export const TITLE_PLACEMENT = {
  top: { percent: 12, offset: 0, an: 8 },
  middle: { percent: 50, offset: -50, an: 5 },
  bottom: { percent: 89, offset: -100, an: 2 },
  seam: { percent: 50, offset: -50, an: 5 },
} as const;

/** Center the whole title banner across the panel boundary, including after a panel swap. */
export function resolveTitlePlacement(position: TitlePosition = "top", splitScreen?: SplitScreen | null) {
  if (position === "seam" && splitScreen) {
    return { percent: (splitScreen.gameplayOnTop ? 1 - FACECAM_SHARE : FACECAM_SHARE) * 100, offset: -50, an: 5 };
  }
  return TITLE_PLACEMENT[position];
}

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
export const CROP_MODES = ["fill", "face", "blur", "manual"] as const;
export type CropMode = (typeof CROP_MODES)[number];

export const WATERMARK_MAX_LEN = 40;
export const WATERMARK_OPACITY_BOUNDS = { min: 0.2, max: 1 } as const;

export type GenerationSettings = {
  presetName: string;
  streamerName: string;
  /** Desired clip length window in seconds. */
  minLength: number;
  maxLength: number;
  /** Fixed number of clips, or "auto" to let the AI decide (scales with length). */
  clipCount: number | "auto";
  template: CaptionTemplate;
  captionSize: CaptionSize;
  captionFont: ClipFont;
  captionColor: string;
  captionHighlight: string;
  showTitle: boolean;
  titleColor: string;
  titleBackground: string;
  titleSize: CaptionSize;
  titlePosition: TitlePosition;
  titleFont: ClipFont;
  subscribeAnimation: SubscribeAnimation;
  subscribeDuration: number;
  subscribeHandle: string;
  subscribeColor: string;
  opening: OpeningMode;
  narrationVoice: NarrationVoice;
  coldOpenStart: number | null;
  coldOpenLength: number | null;
  splitScreen: SplitScreen | null;
  /** How the wide source is fit into the vertical frame. */
  cropMode: CropMode;
  cropFocus: number;
  /** Parallel frame workers per render. 0 = auto (machine-based, gentle). */
  renderConcurrency: number;
  /** Background music: "none", "random", or a track filename from storage/music/. */
  music: string;
  /** Let the AI place meme sound effects at moments within each clip. */
  soundEffects: boolean;
  /** "api" = call the configured provider; "self" = paste into your own AI (no cost). */
  clipFinder: "api" | "self";
  skipManualReview: boolean;
  /** Small channel-handle watermark burned into every clip. Empty = off. */
  watermark: string;
  watermarkPosition: WatermarkPosition;
  watermarkSize: WatermarkSize;
  /** Watermark opacity, 0.2–1. */
  watermarkOpacity: number;
};

export const DEFAULT_SETTINGS: GenerationSettings = {
  presetName: "",
  streamerName: "",
  minLength: 30,
  maxLength: 90,
  clipCount: "auto",
  template: "bold",
  captionSize: "md",
  captionFont: "inter",
  captionColor: "#FFFFFF",
  captionHighlight: "#EC4899",
  showTitle: true,
  titleColor: "#FFFFFF",
  titleBackground: "#080C18",
  titleSize: "md",
  titlePosition: "top",
  titleFont: "inter",
  subscribeAnimation: "none",
  subscribeDuration: 3,
  subscribeHandle: "",
  subscribeColor: "#99E8C7",
  opening: "direct",
  narrationVoice: DEFAULT_NARRATION_VOICE,
  coldOpenStart: null,
  coldOpenLength: null,
  splitScreen: null,
  cropMode: "face",
  cropFocus: 0.5,
  renderConcurrency: 0,
  music: "none",
  soundEffects: true,
  clipFinder: "api",
  skipManualReview: true,
  watermark: "",
  watermarkPosition: "bottom-right",
  watermarkSize: "sm",
  watermarkOpacity: 0.6,
};

export const LENGTH_BOUNDS = { min: 15, max: 180 } as const;
export const COUNT_BOUNDS = { min: 1, max: 10 } as const;
export const AUTOPILOT_CLIP_LIMIT = 50;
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
export function parseSettings(json: string | null | undefined, clipLimit = AUTOPILOT_CLIP_LIMIT): GenerationSettings {
  if (!json) return DEFAULT_SETTINGS;
  try {
    const raw = JSON.parse(json) as Partial<GenerationSettings> & { narration?: boolean };
    const minLength = clamp(Number(raw.minLength) || DEFAULT_SETTINGS.minLength, LENGTH_BOUNDS.min, LENGTH_BOUNDS.max);
    const maxLength = clamp(Number(raw.maxLength) || DEFAULT_SETTINGS.maxLength, minLength, LENGTH_BOUNDS.max);
    const clipCount =
      raw.clipCount === "auto" || raw.clipCount == null
        ? ("auto" as const)
        : clamp(Math.round(Number(raw.clipCount)), COUNT_BOUNDS.min, clipLimit);
    return {
      presetName: typeof raw.presetName === "string" ? raw.presetName.trim().slice(0, 60) : "",
      minLength,
      maxLength,
      clipCount,
      template: CAPTION_TEMPLATES.includes(raw.template as CaptionTemplate)
        ? (raw.template as CaptionTemplate)
        : DEFAULT_SETTINGS.template,
      captionSize: CAPTION_SIZES.includes(raw.captionSize as CaptionSize)
        ? (raw.captionSize as CaptionSize)
        : DEFAULT_SETTINGS.captionSize,
      captionColor: hexColor(raw.captionColor, DEFAULT_SETTINGS.captionColor),
      captionFont: parseClipFont(raw.captionFont),
      captionHighlight: hexColor(raw.captionHighlight, DEFAULT_SETTINGS.captionHighlight),
      showTitle: typeof raw.showTitle === "boolean" ? raw.showTitle : DEFAULT_SETTINGS.showTitle,
      titleColor: hexColor(raw.titleColor, DEFAULT_SETTINGS.titleColor),
      titleBackground: hexColor(raw.titleBackground, DEFAULT_SETTINGS.titleBackground),
      titleSize: CAPTION_SIZES.includes(raw.titleSize as CaptionSize) ? raw.titleSize! : DEFAULT_SETTINGS.titleSize,
      streamerName: typeof raw.streamerName === "string" ? raw.streamerName.replace(/\s+/g, " ").trim().slice(0, 100) : "",
      titlePosition: TITLE_POSITIONS.includes(raw.titlePosition as TitlePosition) ? raw.titlePosition! : DEFAULT_SETTINGS.titlePosition,
      titleFont: parseClipFont(raw.titleFont),
      subscribeAnimation: SUBSCRIBE_ANIMATIONS.includes(raw.subscribeAnimation as SubscribeAnimation) ? raw.subscribeAnimation! : "none",
      subscribeDuration: typeof raw.subscribeDuration === "number" && Number.isFinite(raw.subscribeDuration) ? clamp(Math.round(raw.subscribeDuration), 2, 6) : 3,
      subscribeHandle: typeof raw.subscribeHandle === "string" ? raw.subscribeHandle.replace(/[\x00-\x1F\x7F]/g, "").trim().slice(0,40) : "",
      subscribeColor: hexColor(raw.subscribeColor, "#99E8C7"),
      narrationVoice: parseNarrationVoice(raw.narrationVoice),
      opening: raw.opening && OPENING_MODES.includes(raw.opening) ? raw.opening
        : raw.narration === true ? "narration" : "direct",
      coldOpenStart: typeof raw.coldOpenStart === "number" && Number.isFinite(raw.coldOpenStart)
        ? clamp(raw.coldOpenStart, 0, LENGTH_BOUNDS.max) : null,
      splitScreen: parseSplitScreen(raw.splitScreen),
      coldOpenLength: typeof raw.coldOpenLength === "number" && Number.isFinite(raw.coldOpenLength)
        ? clamp(raw.coldOpenLength, 1, 12) : null,
      // cropMode superseded the old smartCrop boolean — migrate legacy values
      cropMode: CROP_MODES.includes(raw.cropMode as CropMode)
        ? (raw.cropMode as CropMode)
        : typeof (raw as { smartCrop?: unknown }).smartCrop === "boolean"
          ? (raw as { smartCrop?: boolean }).smartCrop
            ? "face"
            : "fill"
          : DEFAULT_SETTINGS.cropMode,
      cropFocus: typeof raw.cropFocus === "number" && Number.isFinite(raw.cropFocus)
        ? clamp(raw.cropFocus, 0, 1)
        : DEFAULT_SETTINGS.cropFocus,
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
      skipManualReview: typeof raw.skipManualReview === "boolean" ? raw.skipManualReview : DEFAULT_SETTINGS.skipManualReview,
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

function hexColor(value: unknown, fallback: string) {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value.toUpperCase() : fallback;
}

/**
 * The render-time visual style — the subset a clip can override individually
 * (edit one rendered clip without touching the rest of the video).
 */
export type RenderStyle = Pick<
  GenerationSettings,
  | "template"
  | "captionSize"
  | "captionFont"
  | "captionColor"
  | "captionHighlight"
  | "showTitle"
  | "titleColor"
  | "titleBackground"
  | "titleSize"
  | "titlePosition"
  | "titleFont"
  | "subscribeAnimation"
  | "subscribeDuration"
  | "subscribeHandle"
  | "subscribeColor"
  | "opening"
  | "narrationVoice"
  | "coldOpenStart"
  | "coldOpenLength"
  | "splitScreen"
  | "cropMode"
  | "cropFocus"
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
    captionFont: s.captionFont,
    captionColor: s.captionColor,
    captionHighlight: s.captionHighlight,
    showTitle: s.showTitle,
    titleColor: s.titleColor,
    titleBackground: s.titleBackground,
    titleSize: s.titleSize,
    titlePosition: s.titlePosition,
    titleFont: s.titleFont,
    subscribeAnimation: s.subscribeAnimation,
    subscribeDuration: s.subscribeDuration,
    subscribeHandle: s.subscribeHandle,
    subscribeColor: s.subscribeColor,
    opening: s.opening,
    narrationVoice: s.narrationVoice,
    coldOpenStart: s.coldOpenStart,
    coldOpenLength: s.coldOpenLength,
    splitScreen: s.splitScreen,
    cropMode: s.cropMode,
    cropFocus: s.cropFocus,
    music: s.music,
    watermark: s.watermark,
    watermarkPosition: s.watermarkPosition,
    watermarkSize: s.watermarkSize,
    watermarkOpacity: s.watermarkOpacity,
  };
}

export function renderStyleOverrides(base: GenerationSettings, style: RenderStyle): string | null {
  const defaults = pickRenderStyle(base);
  const validated = pickRenderStyle(effectiveClipSettings(base, JSON.stringify(style)));
  const overrides = Object.entries(validated).filter(([key, value]) =>
    key === "splitScreen" ? JSON.stringify(value) !== JSON.stringify(defaults.splitScreen)
      : value !== defaults[key as keyof RenderStyle]);
  return overrides.length ? JSON.stringify(Object.fromEntries(overrides)) : null;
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
  let override: (Partial<RenderStyle> & { narration?: boolean }) | null;
  try {
    override = JSON.parse(overrideJson);
  } catch {
    return base;
  }
  // Re-run through parseSettings so the merged result is clamped/whitelisted.
  if (!override) return base;
  const opening = override.opening ?? (typeof override.narration === "boolean"
    ? (override.narration ? "narration" : "direct") : base.opening);
  return parseSettings(JSON.stringify({ ...base, ...override, opening }));
}
