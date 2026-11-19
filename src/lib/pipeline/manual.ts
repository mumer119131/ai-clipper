import { hasNarration } from "@/lib/opening";
import {
  CATEGORIES,
  fmtTime,
  normalizeCategory,
  resolveClipBounds,
  segmentText,
} from "./clip-bounds";
import type { GenerationSettings } from "@/lib/generation-settings";
import type { ClipSpec, Segment } from "./types";
import { editorialPrompt, type EditorialContext } from "./editorial-context";
import { NARRATION_INSTRUCTION } from "./narration-prompt";

/** Default per-part input budget (characters) for the chunked prompt. */
export const DEFAULT_PART_CHARS = 12_000;
const MIN_PART_CHARS = 3_000;

export type ClipFinderInput = EditorialContext & {
  /** Pre-rendered, index-numbered transcript lines (see renderTranscriptLines). */
  lines: string[];
  minLength: number;
  maxLength: number;
  clipCount: number | "auto";
  narration: boolean;
};

/** Render segments into the numbered, timestamped lines the prompt references. */
export function renderTranscriptLines(segments: Segment[]): string[] {
  return segments.map((s, i) => `[${i}] (${fmtTime(s.start)}) ${s.text}`);
}

/** The task description (everything except the transcript and the JSON spec). */
export function taskInstructions(input: ClipFinderInput): string {
  const { minLength, maxLength, clipCount } = input;
  const countLine =
    clipCount === "auto"
      ? `Pick every genuinely strong moment — scale the count to the video's length, since a longer video naturally yields more clips. Use your judgment; never force weak or repetitive moments just to hit a number.`
      : `Pick exactly ${clipCount} — the strongest moments.`;
  return [
    "You are a short-form video editor. Each transcript line is numbered [index] and timestamped.",
    ...editorialPrompt(input),
    ``,
    `Find the moments worth clipping into ${minLength}-${maxLength} second vertical clips (funny exchanges, emotional beats, hot takes, surprising facts, great stories, strong advice). ${countLine}`,
    ``,
    `Rules:`,
    `- Each moment must make sense without outside context.`,
    `- Mark each with the [index] of its first and last line.`,
    `- Aim for ${minLength}-${maxLength} seconds of talk time; prefer complete thoughts, and lean longer when the moment sustains it.`,
    `- Skip sponsor reads, intros, housekeeping, and low-energy rambling.`,
    `- Avoid near-duplicates; favor variety of category.`,
    "Keep the setup and payoff together. Write the title, hook, description, and hashtags about what the chosen clip supports.",
  ].join("\n");
}

/** The strict-JSON output spec the AI must answer with (goes in the last part). */
export function outputSpec(narration: boolean): string {
  return [
    ...(narration ? [NARRATION_INSTRUCTION] : []),
    `Respond with ONLY a JSON object in exactly this shape — no prose, no markdown fences:`,
    `{`,
    `  "clips": [`,
    `    {`,
    `      "startIndex": <number>,`,
    `      "endIndex": <number>,`,
    `      "title": "<punchy title, no clickbait caps>",`,
    `      "hook": "<short on-screen hook line>",`,
    `      "category": "<one of: ${CATEGORIES.join(", ")}>",`,
    `      "reason": "<one sentence on why it works>",`,
    `      "score": <virality 0-100>,`,
    `      "hashtags": ["<lowercase, no # symbol>", "..."],`,
    `      "youtubeTitle": "<curiosity-driven YouTube title, <=100 chars, one emoji ok>",`,
    `      "youtubeDescription": "<2-4 engaging sentences, then a blank line, then hashtags>"`,
    `    }`,
    `  ]`,
    `}`,
  ].join("\n");
}

/**
 * Build the self-mode prompt(s) the user pastes into their own AI web chat
 * (ChatGPT, Claude.ai, …), split so each pasted part stays under `maxCharsPerPart`.
 *
 * The whole transcript fits in one part → a single self-contained prompt. When it
 * doesn't, the transcript is split on line boundaries (never mid-line) across N
 * parts: part 1 carries the task and asks the AI to acknowledge and wait; middle
 * parts just add more transcript; the final part carries the JSON spec and asks
 * for the answer. Line [index] numbering stays global so the returned indices
 * still resolve. Client- and server-safe (no server-only imports).
 */
export function buildClipFinderParts(
  input: ClipFinderInput,
  maxCharsPerPart: number = DEFAULT_PART_CHARS,
): string[] {
  const task = taskInstructions(input);
  const spec = outputSpec(input.narration);

  const single = [task, ``, spec, ``, `Transcript:`, ...input.lines].join("\n");
  const max = Math.max(MIN_PART_CHARS, Math.floor(maxCharsPerPart) || DEFAULT_PART_CHARS);
  if (single.length <= max) return [single];

  // Reserve room for the largest wrapper a single part might carry, so the
  // rendered part (wrapper + transcript) still fits the user's budget.
  const reserve = Math.max(task.length, spec.length) + 300;
  const budget = Math.max(1_000, max - reserve);

  // Pack lines onto parts, never splitting a line across the boundary.
  const chunks: string[][] = [];
  let cur: string[] = [];
  let len = 0;
  for (const line of input.lines) {
    const add = line.length + 1;
    if (cur.length > 0 && len + add > budget) {
      chunks.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(line);
    len += add;
  }
  if (cur.length > 0) chunks.push(cur);

  const n = chunks.length;
  return chunks.map((chunk, i) => {
    const part = i + 1;
    const body = chunk.join("\n");
    if (i === 0) {
      return [
        task,
        ``,
        `The transcript is long, so I'm sending it in ${n} parts. This is PART 1 of ${n} — do NOT analyze it yet. Just reply "OK — send the next part" and wait for the rest.`,
        ``,
        `Transcript (part 1 of ${n}):`,
        body,
      ].join("\n");
    }
    if (part < n) {
      return [
        `PART ${part} of ${n} of the transcript — still not the end. Do NOT analyze yet; reply "OK — send the next part" and wait.`,
        ``,
        `Transcript (part ${part} of ${n}):`,
        body,
      ].join("\n");
    }
    return [
      `PART ${n} of ${n} — the FINAL part. You now have the complete transcript from all ${n} parts.`,
      ``,
      `Transcript (part ${n} of ${n}):`,
      body,
      ``,
      `Now review the ENTIRE transcript (all ${n} parts together) and find the clips.`,
      spec,
    ].join("\n");
  });
}

/**
 * Convenience single-shot prompt (whole transcript in one paste). Kept for
 * callers that don't chunk.
 */
export function buildClipFinderPrompt(
  segments: Segment[],
  video: EditorialContext,
  settings: GenerationSettings,
): string {
  return buildClipFinderParts(
    {
      ...video,
      lines: renderTranscriptLines(segments),
      minLength: settings.minLength,
      maxLength: settings.maxLength,
      clipCount: settings.clipCount,
      narration: hasNarration(settings.opening),
    },
    Number.POSITIVE_INFINITY,
  )[0];
}

type RawClip = {
  startIndex?: unknown;
  endIndex?: unknown;
  title?: unknown;
  hook?: unknown;
  category?: unknown;
  reason?: unknown;
  score?: unknown;
  hashtags?: unknown;
  youtubeTitle?: unknown;
  youtubeDescription?: unknown;
};

function extractJson(raw: string): unknown {
  let text = raw
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/```(?:json)?/g, "")
    .trim();
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first === -1 || last <= first) throw new Error("No JSON object found in the pasted text.");
  text = text.slice(first, last + 1);
  return JSON.parse(text);
}

function num(v: unknown, fallback: number): number {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Parse the JSON the user pasted back from their AI into ClipSpecs, reusing
 * the same bounds resolution as the API path. Throws friendly errors.
 */
export function parseClipFinderOutput(
  raw: string,
  segments: Segment[],
  settings: GenerationSettings,
): ClipSpec[] {
  if (!raw.trim()) throw new Error("Paste the JSON output from your AI first.");

  let parsed: unknown;
  try {
    parsed = extractJson(raw);
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : "Could not read JSON from the pasted text.");
  }

  const clipsRaw: RawClip[] = Array.isArray(parsed)
    ? (parsed as RawClip[])
    : Array.isArray((parsed as { clips?: unknown }).clips)
      ? ((parsed as { clips: RawClip[] }).clips)
      : [];
  if (clipsRaw.length === 0) {
    throw new Error("No clips found in the pasted JSON. Expected a { \"clips\": [...] } object.");
  }

  const specs: ClipSpec[] = [];
  for (const c of clipsRaw) {
    const startIndex = num(c.startIndex, NaN);
    const endIndex = num(c.endIndex, NaN);
    if (!Number.isFinite(startIndex) || !Number.isFinite(endIndex)) continue;

    const bounds = resolveClipBounds(segments, startIndex, endIndex, {
      minLength: settings.minLength,
      maxLength: settings.maxLength,
      videoDuration: segments[segments.length - 1]?.end ?? 0,
    });
    if (!bounds) continue;

    // Drop near-duplicates from overlapping picks
    if (specs.some((s) => Math.abs(s.start - bounds.start) < 10)) continue;

    const fallbackText = segmentText(segments, startIndex, endIndex).slice(0, 80);
    specs.push({
      start: bounds.start,
      end: bounds.end,
      title: String(c.title ?? "").trim() || fallbackText || "Untitled clip",
      hook: String(c.hook ?? "").trim() || null,
      reason: String(c.reason ?? "").trim(),
      category: normalizeCategory(typeof c.category === "string" ? c.category : undefined),
      score: Math.max(0, Math.min(100, num(c.score, 50))),
      hashtags: Array.isArray(c.hashtags)
        ? c.hashtags.map((h) => String(h).replace(/^#/, "").toLowerCase()).filter(Boolean).slice(0, 6)
        : [],
      ytTitle: String(c.youtubeTitle ?? "").trim().slice(0, 100) || null,
      ytDescription: String(c.youtubeDescription ?? "").trim().slice(0, 5000) || null,
    });
  }

  if (specs.length === 0) {
    throw new Error("None of the pasted clips were valid. Check the index numbers and try again.");
  }
  return specs.sort((a, b) => b.score - a.score);
}

/** A standalone single-message prompt, without multipart acknowledgement instructions. */
export function completeClipFinderPrompt(input: ClipFinderInput): string {
  return buildClipFinderParts(input, Number.POSITIVE_INFINITY)[0];
}

export function promptStatistics(input: ClipFinderInput) {
  const prompt = completeClipFinderPrompt(input);
  const estimatedTokens = Math.ceil(prompt.length / 4);
  const outputReserve = 8192;
  const recommendedContext = [16000, 32000, 64000, 128000, 256000, 1000000].find(size => size >= estimatedTokens + outputReserve) ?? null;
  return { characters: prompt.length, estimatedTokens, lines: input.lines.length, outputReserve, recommendedContext };
}
