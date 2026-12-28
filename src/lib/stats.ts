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

export function pullbackStart(data: Stats) {
  return introFrames + Math.round((data.items.length * data.secondsPerItem + data.winnerHold) * statsFps);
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
  const stride = statsFps * data.secondsPerItem;
  const values = data.items.map(item => item.value).sort((a, b) => a - b);
  const sounds = values.flatMap((value, index) => {
    const start = introFrames + Math.ceil(index * stride);
    const end = introFrames + Math.ceil(index * stride + data.growthFraction * stride);
    const cues = [];
    const rank = values.length - index;
    const reward = data.podiumSounds && rank <= 3 && values[index + 1] !== value;
    // Work backward so the last click or podium sound lands on the final value.
    if (reward) cues.push({ frame: end, file: ["winner.wav", "silver.wav", "bronze.wav"][rank - 1], duration: rank === 1 ? 45 : 18 });
    if (data.soundEffects) {
      for (let frame = end; frame > start; ) {
        if (!reward || frame !== end) cues.push({ frame, file: "tick.wav", duration: 2 });
        const remaining = (end - frame) / (end - start);
        frame -= Math.round(3 + 7 * remaining);
      }
    }
    return cues.reverse();
  });
  sounds.unshift({ frame: titleHoldFrames, file: "title-swish.wav", duration: introFrames - titleHoldFrames });
  if (data.subscribeAnimation === "buttons") {
    const start = outroStart(data);
    const length = statsFrames(data) - start;
    for (const at of buttonPresses) {
      sounds.push({ frame: start + Math.ceil(length * at), file: "click.wav", duration: 3 });
    }
  }
  return sounds;
}
