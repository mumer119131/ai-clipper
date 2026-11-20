import { DEFAULT_SETTINGS, type TitlePosition } from "../src/lib/generation-settings";
import type { SubscribeAnimation } from "../src/lib/subscribe-animation";
import type { ClipFont } from "../src/lib/clip-fonts";
import type { SplitScreen } from "../src/lib/split-screen";

/** One caption word, timestamps in seconds relative to the clip start. */
export type CaptionWord = { start: number; end: number; word: string };

export type CaptionTemplate = "bold" | "boxed" | "minimal" | "pop" | "neon" | "gradient";
export type CaptionSize = "sm" | "md" | "lg";

/** Face-aware pan track: normalized horizontal focus (0..1) over clip time. */
export type CropTrack = {
  width: number;
  height: number;
  track: { t: number; x: number }[];
};

export type ClipProps = {
  /** URL the renderer can fetch the raw segment from (served by the Next app). */
  videoSrc: string;
  durationSec: number;
  /** Short title shown at the top throughout the clip. */
  hook: string | null;
  words: CaptionWord[];
  /** Highlight color for the active caption word. */
  accent: string;
  captionColor: string;
  captionFont: ClipFont;
  titleColor: string;
  titleBackground: string;
  titleSize: CaptionSize;
  titlePosition?: TitlePosition;
  titleFont: ClipFont;
  subscribeAnimation?: SubscribeAnimation;
  subscribeDuration?: number;
  subscribeHandle?: string;
  subscribeColor?: string;
  narration?: { text: string; frames: number; audioSrc: string };
  coldOpen?: { videoSrc: string; frames: number; words: CaptionWord[]; cropTrack: CropTrack | null };
  splitScreen?: SplitScreen | null;
  showProgressBar: boolean;
  template: CaptionTemplate;
  captionSize: CaptionSize;
  /** When set (and cropMode "face"), the crop pans to follow the face. */
  cropTrack: CropTrack | null;
  /** fill = center-crop · face = follow face · blur = fit width, blurred bg. */
  cropMode: "fill" | "face" | "blur" | "manual";
  cropFocus: number;
  /** Small channel-handle watermark. Empty string = no watermark. */
  watermark: string;
  watermarkPosition: WatermarkPosition;
  watermarkSize: CaptionSize;
  watermarkOpacity: number;
};

export type WatermarkPosition = "bottom-right" | "bottom-left" | "top-right" | "top-left";

export const FPS = 30;
export const OUT_WIDTH = 1080;
export const OUT_HEIGHT = 1920;
export const clipFrames = (durationSec: number) => Math.max(FPS, Math.round(durationSec * FPS));
export const openingFrames = ({ narration, coldOpen }: Pick<ClipProps, "narration" | "coldOpen">) =>
  (narration?.frames ?? 0) + (coldOpen?.frames ?? 0);

/** Quarter speed, slowed further only if an unusually long intro would outlast the source. */
export function splitIntroPlaybackRate(durationSec: number, introFrames: number) {
  return Math.min(0.25, (clipFrames(durationSec) - 1) / Math.max(1, introFrames));
}

export const defaultClipProps: ClipProps = {
  videoSrc: "",
  durationSec: 10,
  hook: "This changes everything",
  words: [],
  accent: DEFAULT_SETTINGS.captionHighlight,
  captionColor: DEFAULT_SETTINGS.captionColor,
  captionFont: DEFAULT_SETTINGS.captionFont,
  titleColor: DEFAULT_SETTINGS.titleColor,
  titleBackground: DEFAULT_SETTINGS.titleBackground,
  titleSize: DEFAULT_SETTINGS.titleSize,
  titlePosition: DEFAULT_SETTINGS.titlePosition,
  titleFont: DEFAULT_SETTINGS.titleFont,
  subscribeAnimation: DEFAULT_SETTINGS.subscribeAnimation,
  subscribeDuration: DEFAULT_SETTINGS.subscribeDuration,
  subscribeHandle: DEFAULT_SETTINGS.subscribeHandle,
  subscribeColor: DEFAULT_SETTINGS.subscribeColor,
  showProgressBar: true,
  template: "bold",
  captionSize: "md",
  cropTrack: null,
  cropMode: "fill",
  cropFocus: 0.5,
  watermark: "@yourchannel",
  watermarkPosition: "bottom-right",
  watermarkSize: "sm",
  watermarkOpacity: 0.6,
};
