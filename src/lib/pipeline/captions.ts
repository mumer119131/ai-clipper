import type { Segment, Word } from "./types";
import { cleanCaptionText } from "../caption-text";

/**
 * Extract the words spoken inside [clipStart, clipEnd] and rebase their
 * timestamps to be relative to the clip start (what the Remotion comp needs).
 */
export function clipWords(segments: Segment[], clipStart: number, clipEnd: number): Word[] {
  const words: Word[] = [];
  for (const seg of segments) {
    if (seg.end < clipStart || seg.start > clipEnd) continue;
    for (const w of seg.words) {
      if (w.start < clipStart - 0.2 || w.start > clipEnd) continue;
      const word = cleanCaptionText(w.word);
      if (!word) continue;
      const start = Math.max(0, w.start - clipStart);
      const end = Math.max(start + 0.05, Math.min(w.end, clipEnd) - clipStart);
      words.push({ start, end, word });
    }
  }
  words.sort((a, b) => a.start - b.start);
  return words;
}
