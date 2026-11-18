import { z } from "zod";
import { AUTOPILOT_CLIP_LIMIT, COUNT_BOUNDS, DEFAULT_SETTINGS, LENGTH_BOUNDS, parseSettings, type GenerationSettings } from "./generation-settings";

export type AutopilotPreset = {
  settings: GenerationSettings;
  mode: "private" | "scheduled";
  minimumScore: number;
  slots: string[];
  madeForKids: boolean;
};

export type AutopilotRun = Omit<AutopilotPreset, "settings"> & { channelId: string };

export const DEFAULT_AUTOPILOT: AutopilotPreset = {
  settings: { ...DEFAULT_SETTINGS, clipCount: 3, soundEffects: false },
  mode: "private",
  minimumScore: 75,
  slots: ["13:00", "17:00", "20:30"],
  madeForKids: false,
};

const presetSchema = z.object({
  settings: z.object({
    clipCount: z.number().int().min(COUNT_BOUNDS.min).max(AUTOPILOT_CLIP_LIMIT),
    minLength: z.number().int().min(LENGTH_BOUNDS.min).max(LENGTH_BOUNDS.max).optional(),
    maxLength: z.number().int().min(LENGTH_BOUNDS.min).max(LENGTH_BOUNDS.max).optional(),
  }).passthrough().refine(
    ({ minLength, maxLength }) => minLength === undefined || maxLength === undefined || maxLength >= minLength,
    { path: ["maxLength"], message: "Maximum clip length must be at least the minimum clip length." },
  ),
  mode: z.enum(["private", "scheduled"]),
  minimumScore: z.number().int().min(0).max(100),
  slots: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1).max(6),
  madeForKids: z.boolean(),
});

export function validateAutopilot(value: unknown): { ok: true; preset: AutopilotPreset } | { ok: false; message: string } {
  const parsed = presetSchema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const [group, field] = issue.path;
    let message = "Check the Autopilot preset.";
    if (group === "settings" && field === "clipCount") {
      message = `Maximum clips per video must be a whole number from ${COUNT_BOUNDS.min} to ${AUTOPILOT_CLIP_LIMIT}.`;
    } else if (group === "settings" && (field === "minLength" || field === "maxLength")) {
      message = issue.code === "custom" ? issue.message :
        `${field === "minLength" ? "Minimum" : "Maximum"} clip length must be a whole number from ${LENGTH_BOUNDS.min} to ${LENGTH_BOUNDS.max} seconds.`;
    } else if (group === "minimumScore") {
      message = "Minimum AI score must be a whole number from 0 to 100.";
    } else if (group === "slots") {
      message = "Enter one to six daily posting times in 24-hour PKT format, separated by commas.";
    }
    return { ok: false, message };
  }
  const { settings, slots, ...rest } = parsed.data;
  return {
    ok: true,
    preset: {
      ...rest,
      slots: [...new Set(slots)].sort(),
      settings: { ...parseSettings(JSON.stringify(settings)), clipFinder: "api" },
    },
  };
}

export function readAutopilot(json: string | null): AutopilotPreset {
  try {
    const result = validateAutopilot(JSON.parse(json ?? "null"));
    return result.ok ? result.preset : DEFAULT_AUTOPILOT;
  } catch {
    return DEFAULT_AUTOPILOT;
  }
}

export function readAutopilotRun(json: string | null): AutopilotRun | null {
  return json ? JSON.parse(json) as AutopilotRun : null;
}

export function selectAutopilotClips<T extends { start: number; end: number; score: number }>(
  clips: T[],
  limit: number,
  minimumScore: number,
): T[] {
  const selected: T[] = [];
  for (const clip of [...clips].sort((a, b) => b.score - a.score)) {
    if (clip.score < minimumScore || selected.length >= limit) break;
    if (selected.some((other) => clip.start < other.end && other.start < clip.end)) continue;
    selected.push(clip);
  }
  return selected;
}
