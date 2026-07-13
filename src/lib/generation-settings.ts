/** Per-video generation options chosen on the generate screen. */

export const CAPTION_TEMPLATES = ["bold", "boxed", "minimal"] as const;
export type CaptionTemplate = (typeof CAPTION_TEMPLATES)[number];

export const CAPTION_SIZES = ["sm", "md", "lg"] as const;
export type CaptionSize = (typeof CAPTION_SIZES)[number];

export type GenerationSettings = {
  /** Desired clip length window in seconds. */
  minLength: number;
  maxLength: number;
  /** Fixed number of clips, or "auto" to let the AI decide (up to 8). */
  clipCount: number | "auto";
  template: CaptionTemplate;
  captionSize: CaptionSize;
  /** Pan the vertical crop to follow the speaker's face. */
  smartCrop: boolean;
  /** Background music: "none", "random", or a track filename from storage/music/. */
  music: string;
  /** Let the AI place meme sound effects at moments within each clip. */
  soundEffects: boolean;
  /** "api" = call the configured provider; "self" = paste into your own AI (no cost). */
  clipFinder: "api" | "self";
};

export const DEFAULT_SETTINGS: GenerationSettings = {
  minLength: 30,
  maxLength: 90,
  clipCount: "auto",
  template: "bold",
  captionSize: "md",
  smartCrop: true,
  music: "none",
  soundEffects: true,
  clipFinder: "api",
};

export const LENGTH_BOUNDS = { min: 15, max: 180 } as const;
export const COUNT_BOUNDS = { min: 1, max: 10 } as const;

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
      smartCrop: typeof raw.smartCrop === "boolean" ? raw.smartCrop : DEFAULT_SETTINGS.smartCrop,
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
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}
