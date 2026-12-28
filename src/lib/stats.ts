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
  secondsPerItem: z.number().min(1).max(5).default(2),
  items: z.array(entry).min(2).max(25),
});
export const renderStatsSchema = statsSchema.extend({
  items: z.array(entry.extend({
    image: z.string().max(120000).regex(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/).optional(),
  })).min(2).max(25),
});
export type Stats = z.infer<typeof statsSchema>;
export const sampleStats: Stats = {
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
};
export const statsFps = 30;
export const statsFrames = (data: Stats) => Math.round((data.items.length * data.secondsPerItem + 1.5) * statsFps);

export const growthFraction = 0.77;

export function statsSounds(data: Stats) {
  if (!data.soundEffects) return [];
  const stride = statsFps * data.secondsPerItem;
  return data.items.flatMap((_, index) => [
    { frame: Math.ceil(index * stride), file: "rise.wav" },
    { frame: Math.ceil(index * stride + growthFraction * stride),
      file: index === data.items.length - 1 ? "finish.wav" : "land.wav" },
  ]);
}
