import type { LanguageModel } from "ai";
import { generateStructured } from "./structured";
import { z } from "zod";
import type { ClipSpec, Segment } from "./types";

const CHUNK_SECONDS = 15 * 60;
const OVERLAP_SECONDS = 60;
const START_PAD = 1.5;
const END_PAD = 1.0;
const AUTO_MAX_CLIPS = 8;

const CATEGORIES = ["funny", "emotional", "insightful", "controversial", "surprising", "other"] as const;

// Lenient by design: local models return numbers as strings, invent category
// names, or omit fields. Coerce and default instead of rejecting a whole
// generation over a cosmetic mismatch.
const candidateSchema = z.object({
  startIndex: z.coerce.number().describe("Index of the first transcript line of the moment"),
  endIndex: z.coerce.number().describe("Index of the last transcript line of the moment"),
  category: z.string().default("other").describe(`One of: ${CATEGORIES.join(", ")}`),
  reason: z.string().default("").describe("One sentence on why this moment works as a short clip"),
  quote: z.string().default("").describe("The most quotable line from the moment"),
  score: z.coerce.number().default(50).describe("Virality potential 0-100"),
});

const pass1Schema = z.object({ candidates: z.array(candidateSchema).default([]) });

const pass2Schema = z.object({
  clips: z
    .array(
      z.object({
        candidateId: z.coerce.number().describe("The id of the chosen candidate"),
        title: z.string().default("").describe("Punchy clip title, no clickbait caps"),
        hook: z.string().nullish().describe("Short on-screen hook line for the first seconds"),
        hashtags: z.array(z.string()).default([]).describe("Lowercase hashtags without #"),
        score: z.coerce.number().default(50),
      }),
    )
    .default([]),
});

type Candidate = z.infer<typeof candidateSchema> & { start: number; end: number; text: string };

function chunkSegments(segments: Segment[]): { offset: number; segments: Segment[] }[] {
  const total = segments[segments.length - 1]?.end ?? 0;
  if (total <= CHUNK_SECONDS) return [{ offset: 0, segments }];

  const chunks: { offset: number; segments: Segment[] }[] = [];
  for (let t = 0; t < total; t += CHUNK_SECONDS - OVERLAP_SECONDS) {
    const windowEnd = t + CHUNK_SECONDS;
    const inWindow = segments.filter((s) => s.start >= t && s.start < windowEnd);
    if (inWindow.length > 0) chunks.push({ offset: t, segments: inWindow });
    if (windowEnd >= total) break;
  }
  return chunks;
}

function fmt(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function renderTranscript(segments: Segment[], indexOffset: number): string {
  return segments
    .map((s, i) => `[${i + indexOffset}] (${fmt(s.start)}) ${s.text}`)
    .join("\n");
}

export async function findHighlights(opts: {
  model: LanguageModel;
  segments: Segment[];
  videoTitle: string;
  videoDuration: number;
  /** Desired clip length window in seconds. */
  minLength: number;
  maxLength: number;
  /** Fixed number of clips, or "auto" to let the AI decide. */
  clipCount: number | "auto";
  /** True for self-hosted models — enables lenient/low-retry generation. */
  local?: boolean;
  onProgress?: (done: number, total: number) => Promise<void> | void;
}): Promise<ClipSpec[]> {
  const { model, segments, videoTitle, videoDuration, minLength, maxLength, clipCount, local, onProgress } = opts;
  const maxClips = clipCount === "auto" ? AUTO_MAX_CLIPS : clipCount;

  // ---- Pass 1: scan each chunk for candidate moments ----
  const chunks = chunkSegments(segments);
  const candidates: Candidate[] = [];

  for (let c = 0; c < chunks.length; c++) {
    const chunk = chunks[c];
    // Global index of this chunk's first segment, so indices resolve globally
    const indexOffset = segments.indexOf(chunk.segments[0]);

    const object = await generateStructured({
      model,
      local,
      arrayKey: "candidates",
      schema: pass1Schema,
      prompt: [
        `You are a short-form video editor scanning a transcript of "${videoTitle}" for moments worth clipping into ${minLength}-${maxLength} second vertical clips.`,
        `Find up to 6 self-contained moments that would hook a viewer: funny exchanges, emotional beats, hot takes, surprising facts, great stories, strong advice.`,
        `Rules:`,
        `- A moment must make sense without outside context.`,
        `- Use the [index] numbers to mark where it starts and ends.`,
        `- Aim for moments spanning roughly ${minLength}-${maxLength} seconds of talk time; prefer complete thoughts over abrupt cuts, and lean toward the longer end when the moment sustains it.`,
        `- Skip sponsor reads, intros, housekeeping, and low-energy rambling.`,
        `- If nothing in this section is clip-worthy, return an empty list. Do not force it.`,
        ``,
        `Transcript section (${fmt(chunk.offset)} onward):`,
        renderTranscript(chunk.segments, indexOffset),
      ].join("\n"),
    });

    for (const cand of object.candidates) {
      // Never trust model indices blindly — clamp to real segment range
      const si = Math.max(0, Math.min(Math.round(cand.startIndex), segments.length - 1));
      const ei = Math.max(si, Math.min(Math.round(cand.endIndex), segments.length - 1));
      const start = Math.max(0, segments[si].start - START_PAD);
      let end = Math.min(videoDuration, segments[ei].end + END_PAD);
      if (end - start > maxLength) end = start + maxLength;
      // The model often marks a tight moment — extend through the following
      // lines until the clip reaches the requested minimum length.
      let cursor = ei;
      while (end - start < minLength && cursor + 1 < segments.length) {
        cursor++;
        end = Math.min(videoDuration, segments[cursor].end + END_PAD);
        if (end - start >= maxLength) {
          end = start + maxLength;
          break;
        }
      }
      if (end - start < minLength * 0.8) continue; // couldn't reach a usable length
      const text = segments
        .slice(si, ei + 1)
        .map((s) => s.text)
        .join(" ");
      const category = CATEGORIES.includes(cand.category as (typeof CATEGORIES)[number])
        ? cand.category
        : "other";
      candidates.push({ ...cand, category, startIndex: si, endIndex: ei, start, end, text });
    }
    await onProgress?.(c + 1, chunks.length + 1);
  }

  if (candidates.length === 0) {
    throw new Error("The AI found no clip-worthy moments in this video's transcript.");
  }

  // Drop near-duplicates from overlapping chunks (same starting area)
  candidates.sort((a, b) => a.start - b.start);
  const deduped = candidates.filter(
    (cand, i) => i === 0 || cand.start - candidates[i - 1].start > 10,
  );

  // ---- Pass 2: rank globally, pick the best, write titles ----
  const pass2 = await generateStructured({
    model,
    local,
    arrayKey: "clips",
    schema: pass2Schema,
    prompt: [
      `You are picking the final short-form clips for "${videoTitle}".`,
      clipCount === "auto"
        ? `Below are candidate moments found across the whole video. Choose every genuinely strong one (up to ${maxClips}) — use your judgment on how many this video deserves. Avoid near-duplicates and favor variety of category.`
        : `Below are candidate moments found across the whole video. Choose exactly ${Math.min(maxClips, deduped.length)} — the strongest ones, avoiding near-duplicates and favoring variety of category.`,
      `For each chosen clip write a punchy title, a short on-screen hook line, up to 6 hashtags (no # symbol), and a 0-100 virality score.`,
      ``,
      `Candidates:`,
      ...deduped.map(
        (cand, i) =>
          `#${i} [${fmt(cand.start)}-${fmt(cand.end)}] (${cand.category}, pass-1 score ${cand.score}) "${cand.quote}" — ${cand.text.slice(0, 300)}`,
      ),
    ].join("\n"),
  });

  await onProgress?.(chunks.length + 1, chunks.length + 1);

  const clips: ClipSpec[] = [];
  for (const chosen of pass2.clips.slice(0, maxClips)) {
    const cand = deduped[Math.round(chosen.candidateId)];
    if (!cand) continue;
    clips.push({
      start: cand.start,
      end: cand.end,
      title: chosen.title.trim() || cand.quote.slice(0, 80) || "Untitled clip",
      hook: chosen.hook?.trim() || cand.quote.slice(0, 60) || null,
      reason: cand.reason,
      category: cand.category,
      score: Math.max(0, Math.min(100, chosen.score)),
      hashtags: chosen.hashtags.map((h) => h.replace(/^#/, "").toLowerCase()).filter(Boolean),
    });
  }
  if (clips.length === 0) throw new Error("The AI selected no final clips.");
  return clips.sort((a, b) => b.score - a.score);
}
