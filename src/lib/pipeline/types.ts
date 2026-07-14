export type Word = { start: number; end: number; word: string };

/** One caption line/event with second-based timestamps. */
export type Segment = { start: number; end: number; text: string; words: Word[] };

export type ClipSpec = {
  start: number;
  end: number;
  title: string;
  hook: string | null;
  reason: string;
  category: string;
  score: number;
  hashtags: string[];
  /** YouTube-optimized metadata written during clip finding (may be null). */
  ytTitle: string | null;
  ytDescription: string | null;
};
