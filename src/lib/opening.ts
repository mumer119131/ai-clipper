import type { OpeningMode } from "./generation-settings";
import type { Segment } from "./pipeline/types";

export const OPENING_PREVIEW_SECONDS = 5;

export function coldOpenWindow(duration: number, selected: number | null, selectedLength: number | null = null) {
  const length = Math.min(selectedLength ?? 4, duration);
  const lastStart = Math.max(0, duration - length);
  return {
    start: Math.min(lastStart, Math.max(0, selected ?? duration * 0.3)),
    length,
    lastStart,
  };
}

function tokens(text: string) {
  const ignored = new Set(["the", "and", "that", "this", "with", "from", "into", "then", "just", "speed", "gta", "bro", "his", "her", "for"]);
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((word) => word.length > 2 && !ignored.has(word))
    .map((word) => word.replace(/(?:ing|ed|s)$/, ""));
}

export type OpeningSuggestion = { start: number; length: number; text: string };

/** Rank complete caption phrases against the clip title, without another AI call. */
export function suggestColdOpen(segments: Segment[], clip: { start: number; end: number; title: string }): OpeningSuggestion | null {
  const lines = segments.filter((line) => line.start >= clip.start && line.end <= clip.end);
  const titleTokens = new Set(tokens(clip.title));
  const frequency = new Map<string, number>();
  for (const line of lines) {
    for (const word of new Set(tokens(line.text))) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  const candidates = lines.flatMap((line, index) => {
    if (!/[.!?][\s"']*$/.test(line.text.trim()) && lines[index + 1]) {
      const next = lines[index + 1];
      if (next.end - line.start <= 7 && next.start - line.end < 0.8) {
        return [{ start: line.start, end: Math.max(line.end, next.end), text: line.text + " " + next.text }];
      }
    }
    return [line];
  }).filter((line) => line.end - line.start >= 2 && line.end - line.start <= 8);
  let best: { score: number; suggestion: OpeningSuggestion } | null = null;
  for (const line of candidates) {
    const matched = new Set(tokens(line.text).filter((word) => titleTokens.has(word)));
    const relevance = [...matched].reduce((sum, word) => sum + 1 / (frequency.get(word) ?? 1), 0);
    if (relevance === 0) continue;
    const complete = /[.!?][\s"']*$/.test(line.text.trim());
    const score = relevance * 10 + (complete ? 0.5 : 0) - Math.abs(line.end - line.start - 4) * 0.05;
    if (!best || score > best.score) {
      const start = Math.max(0, line.start - clip.start - 0.1);
      const end = Math.min(clip.end - clip.start, line.end - clip.start + 0.15);
      best = { score, suggestion: { start, length: end - start, text: line.text.replace(/>>\s*/g, "").trim() } };
    }
  }
  return best?.suggestion ?? null;
}

export function hasNarration(opening: OpeningMode) {
  return opening === "narration" || opening === "cold-open-narration";
}

export function hasColdOpen(opening: OpeningMode) {
  return opening === "cold-open" || opening === "cold-open-narration";
}
