import type { Segment } from "@/lib/pipeline/types";

/** Short spoken-text preview for a [start, end] window of the transcript. */
export function excerptFor(segments: Segment[], start: number, end: number): string {
  const words: string[] = [];
  for (const seg of segments) {
    if (seg.end < start || seg.start > end) continue;
    for (const w of seg.words) {
      if (w.start >= start && w.start <= end) words.push(w.word);
      if (words.length > 48) return words.join(" ") + "…";
    }
  }
  return words.join(" ");
}
