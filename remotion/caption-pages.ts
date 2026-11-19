import type { CaptionWord } from "./props";
import { cleanCaptionText } from "../src/lib/caption-text";

const MAX_WORDS_PER_PAGE = 4;
const MAX_PAGE_GAP = 0.8;

export const CAPTION_FONT_SIZE = { sm: 54, md: 70, lg: 88 };
export const CAPTION_LEAD = 0.05;
export const CAPTION_TRAIL = 0.35;
export const WORD_TRAIL = 0.08;

export function paginateCaptions(words: CaptionWord[]) {
  const pages: { start: number; end: number; words: CaptionWord[] }[] = [];
  let current: CaptionWord[] = [];

  for (const original of words) {
    const text = cleanCaptionText(original.word);
    if (!text) continue;
    const word = { ...original, word: text };
    const last = current[current.length - 1];
    if (current.length >= MAX_WORDS_PER_PAGE || (last && word.start - last.end > MAX_PAGE_GAP)) {
      pages.push({ start: current[0].start, end: last.end, words: current });
      current = [];
    }
    current.push(word);
  }
  if (current.length > 0) {
    pages.push({ start: current[0].start, end: current[current.length - 1].end, words: current });
  }
  return pages;
}
