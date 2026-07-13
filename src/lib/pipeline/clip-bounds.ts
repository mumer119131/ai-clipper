import type { Segment } from "./types";

export const CATEGORIES = [
  "funny",
  "emotional",
  "insightful",
  "controversial",
  "surprising",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];

const START_PAD = 1.5;
const END_PAD = 1.0;

export function normalizeCategory(c: string | undefined | null): Category {
  return CATEGORIES.includes(c as Category) ? (c as Category) : "other";
}

export function fmtTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Turn a caption-line index range into padded, length-clamped clip bounds.
 * Pads the edges, caps at maxLength, and extends short picks through the
 * following lines toward minLength. Returns null if it can't reach a usable
 * length. Shared by the API and manual (bring-your-own-AI) clip finders so
 * both produce identical timing.
 */
export function resolveClipBounds(
  segments: Segment[],
  startIndex: number,
  endIndex: number,
  opts: { minLength: number; maxLength: number; videoDuration: number },
): { start: number; end: number } | null {
  const { minLength, maxLength, videoDuration } = opts;
  if (segments.length === 0) return null;

  const si = Math.max(0, Math.min(Math.round(startIndex), segments.length - 1));
  const ei = Math.max(si, Math.min(Math.round(endIndex), segments.length - 1));

  const start = Math.max(0, segments[si].start - START_PAD);
  let end = Math.min(videoDuration, segments[ei].end + END_PAD);
  if (end - start > maxLength) end = start + maxLength;

  let cursor = ei;
  while (end - start < minLength && cursor + 1 < segments.length) {
    cursor++;
    end = Math.min(videoDuration, segments[cursor].end + END_PAD);
    if (end - start >= maxLength) {
      end = start + maxLength;
      break;
    }
  }
  if (end - start < minLength * 0.8) return null;
  return { start, end };
}

export function segmentText(segments: Segment[], startIndex: number, endIndex: number): string {
  const si = Math.max(0, Math.min(Math.round(startIndex), segments.length - 1));
  const ei = Math.max(si, Math.min(Math.round(endIndex), segments.length - 1));
  return segments
    .slice(si, ei + 1)
    .map((s) => s.text)
    .join(" ");
}
