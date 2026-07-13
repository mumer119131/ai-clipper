import { execFile } from "child_process";
import { promisify } from "util";
import { readdir } from "fs/promises";
import { rename, rm } from "fs/promises";
import path from "path";
import type { LanguageModel } from "ai";
import { z } from "zod";
import { STORAGE_DIR } from "./download";
import { generateStructured } from "./structured";
import type { Word } from "./types";

const exec = promisify(execFile);

const EFFECTS_DIR = path.join(STORAGE_DIR, "effects");
const AUDIO_EXTS = new Set([".mp3", ".m4a", ".wav", ".aac", ".ogg"]);
const MAX_EFFECTS_PER_CLIP = 3;

// Hints for common meme SFX so the model knows when each one lands. Unknown
// files fall back to just their name.
const EFFECT_HINTS: Record<string, string> = {
  "vine-boom": "dramatic emphasis — a shocking reveal, bold claim, or hard cut",
  bruh: "disappointment or disbelief — something dumb, a facepalm, an L",
  fah: "comedic exclamation punch on a funny beat",
  rizz: "a smooth, confident, flirtatious, or flex moment",
  airhorn: "hype — a big win or exciting moment",
  boom: "impact on a strong statement",
  applause: "a genuinely impressive or triumphant moment",
};

export type EffectPlacement = { time: number; effect: string; reason: string };

/** Available effect files as { name (no ext), file }. */
export async function listEffects(): Promise<{ name: string; file: string }[]> {
  try {
    return (await readdir(EFFECTS_DIR))
      .filter((f) => AUDIO_EXTS.has(path.extname(f).toLowerCase()))
      .map((f) => ({ name: path.basename(f, path.extname(f)), file: f }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

const schema = z.object({
  effects: z
    .array(
      z.object({
        time: z.coerce.number().describe("Seconds from the clip start"),
        effect: z.string().describe("Must be one of the available effect names"),
        reason: z.string().default("").describe("Why it lands here"),
      }),
    )
    .default([]),
});

/**
 * Ask the model where — if anywhere — a sound effect would enhance this clip.
 * Restraint is the point: most moments get none. Returns validated placements.
 */
export async function detectClipEffects(opts: {
  model: LanguageModel;
  local?: boolean;
  effectNames: string[];
  words: Word[]; // timestamps relative to clip start
  duration: number;
  title: string;
}): Promise<EffectPlacement[]> {
  const { model, local, effectNames, words, duration, title } = opts;
  if (effectNames.length === 0 || words.length === 0) return [];

  const transcript = words
    .map((w) => `[${w.start.toFixed(1)}s] ${w.word}`)
    .join(" ");

  const palette = effectNames
    .map((n) => `- "${n}"${EFFECT_HINTS[n] ? `: ${EFFECT_HINTS[n]}` : ""}`)
    .join("\n");

  const object = await generateStructured({
    model,
    local,
    arrayKey: "effects",
    schema,
    prompt: [
      `You are a short-form video editor adding meme sound effects to a ${Math.round(duration)}s clip titled "${title}".`,
      `Available effects:`,
      palette,
      ``,
      `Place an effect ONLY at a moment where it genuinely lands — a punchline, a shocking reveal, a flex, an awkward beat. Most clips need 0-1 effects; never force it. Return an empty list if nothing fits.`,
      `Give the time in seconds from the clip start, aligned to the exact word it should hit. Use at most ${MAX_EFFECTS_PER_CLIP}.`,
      ``,
      `Transcript with timestamps:`,
      transcript,
    ].join("\n"),
  });

  const valid = new Set(effectNames);
  const placements: EffectPlacement[] = [];
  for (const e of object.effects) {
    const effect = String(e.effect).trim();
    if (!valid.has(effect)) continue;
    const time = Math.max(0.1, Math.min(duration - 0.2, e.time));
    // Skip effects stacked within 0.5s of an already-placed one
    if (placements.some((p) => Math.abs(p.time - time) < 0.5)) continue;
    placements.push({ time: Math.round(time * 100) / 100, effect, reason: e.reason });
    if (placements.length >= MAX_EFFECTS_PER_CLIP) break;
  }
  return placements.sort((a, b) => a.time - b.time);
}

/**
 * Overlay each placed sound effect onto the clip's audio at its timestamp.
 * Effects sit on top of the voice (and music bed) — not ducked; they're meant
 * to punch. Replaces the file in place. Skips silently if no valid files.
 */
export async function mixEffectsInPlace(
  videoPath: string,
  placements: EffectPlacement[],
): Promise<void> {
  if (placements.length === 0) return;

  const available = await listEffects();
  const byName = new Map(available.map((e) => [e.name, path.join(EFFECTS_DIR, e.file)]));
  const used = placements.filter((p) => byName.has(p.effect));
  if (used.length === 0) return;

  const inputs: string[] = ["-i", videoPath];
  const chains: string[] = ["[0:a]aformat=channel_layouts=stereo:sample_rates=44100[base]"];
  const mixLabels: string[] = ["[base]"];

  used.forEach((p, i) => {
    inputs.push("-i", byName.get(p.effect)!);
    const delayMs = Math.round(p.time * 1000);
    const label = `e${i}`;
    chains.push(
      `[${i + 1}:a]adelay=${delayMs}:all=1,volume=0.8,aformat=channel_layouts=stereo:sample_rates=44100[${label}]`,
    );
    mixLabels.push(`[${label}]`);
  });

  const filter =
    chains.join(";") +
    `;${mixLabels.join("")}amix=inputs=${mixLabels.length}:duration=first:normalize=0,alimiter=limit=0.95[aout]`;

  const tmpPath = videoPath.replace(/\.mp4$/, ".fx.tmp.mp4");
  await exec(
    "ffmpeg",
    [
      "-y",
      ...inputs,
      "-filter_complex",
      filter,
      "-map",
      "0:v",
      "-map",
      "[aout]",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      tmpPath,
    ],
    { timeout: 10 * 60_000, maxBuffer: 16 * 1024 * 1024 },
  );
  await rm(videoPath);
  await rename(tmpPath, videoPath);
}
