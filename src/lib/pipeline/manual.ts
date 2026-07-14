import {
  CATEGORIES,
  fmtTime,
  normalizeCategory,
  resolveClipBounds,
  segmentText,
} from "./clip-bounds";
import type { GenerationSettings } from "@/lib/generation-settings";
import type { ClipSpec, Segment } from "./types";

/**
 * Build a single self-contained prompt the user pastes into their own AI web
 * chat (ChatGPT, Claude.ai, …). It asks for the final clip list in one shot as
 * strict JSON, so the pasted result parses deterministically — no API cost.
 */
export function buildClipFinderPrompt(
  segments: Segment[],
  video: { title: string },
  settings: GenerationSettings,
): string {
  const { minLength, maxLength, clipCount } = settings;
  const countLine =
    clipCount === "auto"
      ? `Pick every genuinely strong moment (up to 8) — use your judgment on how many this video deserves.`
      : `Pick exactly ${clipCount} — the strongest moments.`;

  const transcript = segments
    .map((s, i) => `[${i}] (${fmtTime(s.start)}) ${s.text}`)
    .join("\n");

  return [
    `You are a short-form video editor. Below is the transcript of "${video.title}", with each line numbered [index] and timestamped.`,
    ``,
    `Find the moments worth clipping into ${minLength}-${maxLength} second vertical clips (funny exchanges, emotional beats, hot takes, surprising facts, great stories, strong advice). ${countLine}`,
    ``,
    `Rules:`,
    `- Each moment must make sense without outside context.`,
    `- Mark each with the [index] of its first and last line.`,
    `- Aim for ${minLength}-${maxLength} seconds of talk time; prefer complete thoughts, and lean longer when the moment sustains it.`,
    `- Skip sponsor reads, intros, housekeeping, and low-energy rambling.`,
    `- Avoid near-duplicates; favor variety of category.`,
    ``,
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
    ``,
    `Transcript:`,
    transcript,
  ].join("\n");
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
