import { execFile } from "child_process";
import { promisify } from "util";
import { mkdtemp, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { fetchYoutubeInfo, preferredCaptionTrack } from "@/lib/ytdlp";
import type { Segment, Word } from "./types";

const exec = promisify(execFile);

type Json3Event = {
  tStartMs?: number;
  dDurationMs?: number;
  segs?: { utf8: string; tOffsetMs?: number }[];
};

/**
 * Fetch the video's captions with yt-dlp in YouTube's json3 format, which
 * carries per-word timings for auto-generated subs. Request just one track
 * so a failed download for an unrelated translation cannot block the job.
 */
export async function fetchYoutubeTranscript(url: string): Promise<{ segments: Segment[]; source: string; language: string }> {
  const track = preferredCaptionTrack(await fetchYoutubeInfo(url));
  if (!track) throw new Error("This video has no usable captions. Try a YouTube video with captions.");

  const { language, automatic } = track;
  const dir = await mkdtemp(path.join(tmpdir(), "ai-clipper-subs-"));
  try {
    await exec(
      "yt-dlp",
      [
        "--skip-download",
        "--no-playlist",
        automatic ? "--no-write-subs" : "--write-subs",
        automatic ? "--write-auto-subs" : "--no-write-auto-subs",
        "--sub-langs",
        `^${language}$`,
        "--sub-format",
        "json3",
        "-o",
        path.join(dir, "subs"),
        url,
      ],
      { timeout: 180_000, maxBuffer: 16 * 1024 * 1024 },
    );

    const data = await readFile(path.join(dir, `subs.${language}.json3`), "utf8").catch((err) => {
      if (err.code === "ENOENT") throw new Error("YouTube did not return the selected caption track. Try again.");
      throw err;
    });
    const raw = JSON.parse(data);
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
