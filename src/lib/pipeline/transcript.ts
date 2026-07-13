import { execFile } from "child_process";
import { promisify } from "util";
import { mkdtemp, readFile, readdir, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import type { Segment, Word } from "./types";

const exec = promisify(execFile);

type Json3Event = {
  tStartMs?: number;
  dDurationMs?: number;
  segs?: { utf8: string; tOffsetMs?: number }[];
};

/**
 * Fetch the video's captions with yt-dlp in YouTube's json3 format, which
 * carries per-word timings for auto-generated subs. Prefers manual subs,
 * falls back to auto-captions; prefers English, falls back to whatever
 * language exists.
 */
export async function fetchYoutubeTranscript(url: string): Promise<{ segments: Segment[]; source: string; language: string }> {
  const dir = await mkdtemp(path.join(tmpdir(), "ai-clipper-subs-"));
  try {
    await exec(
      "yt-dlp",
      [
        "--skip-download",
        "--no-playlist",
        "--write-subs",
        "--write-auto-subs",
        "--sub-langs",
        "en.*,en,-live_chat",
        "--sub-format",
        "json3",
        "-o",
        path.join(dir, "subs"),
        url,
      ],
      { timeout: 180_000, maxBuffer: 16 * 1024 * 1024 },
    );

    let files = (await readdir(dir)).filter((f) => f.endsWith(".json3"));
    if (files.length === 0) {
      // No English captions — retry with all languages and take the first
      await exec(
        "yt-dlp",
        [
          "--skip-download",
          "--no-playlist",
          "--write-subs",
          "--write-auto-subs",
          "--sub-langs",
          "all,-live_chat",
          "--sub-format",
          "json3",
          "-o",
          path.join(dir, "subs"),
          url,
        ],
        { timeout: 180_000, maxBuffer: 16 * 1024 * 1024 },
      );
      files = (await readdir(dir)).filter((f) => f.endsWith(".json3"));
    }
    if (files.length === 0) {
      throw new Error(
        "This video has no captions. Whisper transcription for caption-less videos is coming in a later phase.",
      );
    }

    // subs.<lang>.json3 — prefer an "en" variant if several were written
    const file = files.find((f) => /\.en([-.].*)?\.json3$/.test(f)) ?? files[0];
    const language = file.replace(/^subs\./, "").replace(/\.json3$/, "");
    const raw = JSON.parse(await readFile(path.join(dir, file), "utf8"));
    const segments = parseJson3(raw.events ?? []);
    if (segments.length === 0) throw new Error("Captions were empty after parsing.");
    return { segments, source: "youtube", language };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function parseJson3(events: Json3Event[]): Segment[] {
  const segments: Segment[] = [];

  for (const ev of events) {
    if (ev.tStartMs == null || !ev.segs) continue;
    const start = ev.tStartMs / 1000;
    const end = start + (ev.dDurationMs ?? 0) / 1000;

    const words: Word[] = [];
    for (const seg of ev.segs) {
      const text = seg.utf8;
      if (!text || text === "\n") continue;
      const wordStart = start + (seg.tOffsetMs ?? 0) / 1000;
      words.push({ start: wordStart, end, word: text.trim() });
    }
    if (words.length === 0) continue;

    // Approximate each word's end as the next word's start
    for (let i = 0; i < words.length - 1; i++) words[i].end = words[i + 1].start;

    const text = words.map((w) => w.word).join(" ").replace(/\s+/g, " ").trim();
    if (!text) continue;
    segments.push({ start, end: Math.max(end, words[words.length - 1].end), text, words });
  }

  return segments;
}
