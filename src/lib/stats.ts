import { SUBSCRIBE_ANIMATIONS } from "./subscribe-animation";
import { z } from "zod";

const entry = z.object({
  name: z.string().trim().min(1).max(24),
  value: z.number().positive().max(Number.MAX_SAFE_INTEGER),
  image: z.string().trim().max(2048).optional(),
});
export const statsSchema = z.object({
  title: z.string().trim().min(1).max(54),
  unit: z.string().trim().min(1).max(25),
  curiosityHook: z.boolean().default(true),
  dynamicPacing: z.boolean().default(true),
  liveComparisons: z.boolean().default(true),
  winnerSuspense: z.boolean().default(true),
  soundEffects: z.boolean().default(true),
  podiumSounds: z.boolean().default(true),
  effectsVolume: z.number().min(0).max(1).default(0.8),
  background: z.enum(["none", "pulse", "custom"]).default("none"),
  backgroundVolume: z.number().min(0).max(1).default(0.25),
  growthFraction: z.number().min(0.4).max(0.95).default(0.77),
  winnerHold: z.number().min(1.5).max(6).default(1.5),
  channelName: z.string().max(32).default(""),
  subscribeAnimation: z.enum(SUBSCRIBE_ANIMATIONS).default("none"),
  subscribeDuration: z.number().min(2).max(6).default(3),
  secondsPerItem: z.number().min(1).max(5).default(2),
  items: z.array(entry).min(2).max(25),
});
export const renderStatsSchema = statsSchema.extend({
  items: z.array(entry.extend({
    image: z.string().max(120000).regex(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/).optional(),
  })).min(2).max(25),
});
export type Stats = z.infer<typeof statsSchema>;
export const sampleStats = statsSchema.parse({
  title: "Most subscribed creators",
  unit: "Subscribers",
  secondsPerItem: 2,
  soundEffects: true,
  items: [
    { name: "Loop Lab", value: 8500000, image: "/stats/loop.jpg" },
    { name: "Nova Plays", value: 19000000, image: "/stats/nova.jpg" },
    { name: "Pixel Rush", value: 35000000, image: "/stats/pixel.jpg" },
    { name: "Orbit", value: 63000000, image: "/stats/orbit.jpg" },
    { name: "Sky Studio", value: 87000000, image: "/stats/sky.jpg" },
  ],
});
export const statsFps = 30;
export const titleHoldFrames = Math.round(statsFps * 0.9);
export const introFrames = titleHoldFrames + Math.round(statsFps * 0.7);

export const pullbackFrames = statsFps;
export const rankingHoldFrames = 2 * statsFps;
export const rankingFadeFrames = 9;

export const hookFrames = 75;

export function statsTimeline(data: Stats) {
  const items = [...data.items].sort((a, b) => a.value - b.value);
  let cursor = introFrames + (data.curiosityHook ? hookFrames : 0);
  return items.map((item, index) => {
    const rank = items.length - index;
    const pace = rank > 10 ? 0.6 : rank > 5 ? 0.8 : rank > 3 ? 1 : rank === 3 ? 1.25 : rank === 2 ? 1.5 : 2;
    const duration = statsFps * data.secondsPerItem * (data.dynamicPacing ? pace : 1);
    const start = Math.round(cursor);
    const suspense = data.winnerSuspense && rank === 1 && item.value > items[index - 1].value;
    const delay = suspense ? statsFps : 0;
    const end = Math.round(cursor + data.growthFraction * duration) + delay;
    cursor += duration + delay;
    return { item, start, end, suspense, next: Math.round(cursor) };
  });
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });
export function comparisonLabel(value: number, previous: number) {
  if (value === previous) return "Tied";
  const ratio = value / previous;
  if (ratio >= 2 && Number.isFinite(ratio)) return compact.format(ratio) + "×";
  const delta = value - previous;
  return "+" + (delta < 0.01 ? delta.toPrecision(2) : compact.format(delta));
}

// Use a round threshold only when exactly two entries exceed it.
// The metric may be non-additive (e.g. speed), so never assume sums make sense.
export function rankingQuestion(items: Stats["items"]) {
  const values = items.map(item => item.value).sort((a, b) => b - a);
  if (values[0] === values[1]) return "Who shares first place?";
  if (values.length > 2) {
    const power = Math.floor(Math.log10(values[1]));
    for (const factor of [5, 2, 1, 0.5]) {
      const cutoff = factor * 10 ** power;
      if (cutoff >= 1 && values[1] > cutoff && values[2] <= cutoff) {
        return "Which two pass " + compact.format(cutoff) + "?";
      }
    }
  }
  return "Who takes first place?";
}

export function pullbackStart(data: Stats) {
  return statsTimeline(data).at(-1)!.next + Math.round(data.winnerHold * statsFps);
}

export function outroStart(data: Stats) {
  const fade = data.subscribeAnimation === "none" ? 0 : rankingFadeFrames;
  return pullbackStart(data) + pullbackFrames + rankingHoldFrames + fade;
}

export function statsFrames(data: Stats) {
  return outroStart(data) + (data.subscribeAnimation === "none" ? 0 : Math.round(data.subscribeDuration * statsFps));
}

export function backgroundGain(data: Stats, frame: number) {
  return data.backgroundVolume * Math.min(1, frame / 9, (statsFrames(data) - frame) / statsFps);
}

export const buttonPresses = [0.46, 0.76] as const;

export function statsSounds(data: Stats) {
  const timeline = statsTimeline(data);
  const sounds = timeline.flatMap(({ item, start, end, suspense }, index) => {
    const cues = [];
    const rank = timeline.length - index;
    const reward = data.podiumSounds && rank <= 3 && timeline[index + 1]?.item.value !== item.value;
    if (suspense && data.podiumSounds) {
      cues.push({ frame: end - statsFps, file: "roll.wav", duration: statsFps });
    }
    // Work backward so the last click or podium sound lands on the final value.
    if (reward) cues.push({ frame: end, file: ["winner.wav", "silver.wav", "bronze.wav"][rank - 1], duration: rank === 1 ? 45 : 18 });
    if (data.soundEffects) {
      for (let frame = end; frame > start; ) {
        if (!(suspense && data.podiumSounds && frame >= end - statsFps) && (!reward || frame !== end)) cues.push({ frame, file: "tick.wav", duration: 2 });
        const remaining = (end - frame) / (end - start);
        frame -= Math.round(3 + 7 * remaining);
      }
    }
    return cues.sort((a, b) => a.frame - b.frame);
  });
  sounds.unshift({ frame: titleHoldFrames + (data.curiosityHook ? hookFrames : 0), file: "title-swish.wav", duration: introFrames - titleHoldFrames });
  if (data.subscribeAnimation === "buttons") {
    const start = outroStart(data);
    const length = statsFrames(data) - start;
    for (const at of buttonPresses) {
      sounds.push({ frame: start + Math.ceil(length * at), file: "click.wav", duration: 3 });
    }
  }
  return sounds;
}
