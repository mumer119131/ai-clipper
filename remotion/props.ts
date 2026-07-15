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
  /** Short on-screen hook shown for the first seconds. */
  hook: string | null;
  words: CaptionWord[];
  /** Highlight color for the active caption word. */
  accent: string;
  showProgressBar: boolean;
  template: CaptionTemplate;
  captionSize: CaptionSize;
  /** When set (and cropMode "face"), the crop pans to follow the face. */
  cropTrack: CropTrack | null;
  /** fill = center-crop · face = follow face · blur = fit width, blurred bg. */
  cropMode: "fill" | "face" | "blur";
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

export const defaultClipProps: ClipProps = {
  videoSrc: "",
  durationSec: 10,
  hook: "This changes everything",
  words: [],
  accent: "#EC4899",
  showProgressBar: true,
  template: "bold",
  captionSize: "md",
  cropTrack: null,
  cropMode: "fill",
  watermark: "@yourchannel",
  watermarkPosition: "bottom-right",
  watermarkSize: "sm",
  watermarkOpacity: 0.6,
};
