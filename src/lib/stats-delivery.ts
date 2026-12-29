import { statsSeoSchema } from "./stats-seo";
import { z } from "zod";
import { PUBLISHING_PLATFORMS } from "./publishing-plan";

const target = z.object({ platform: z.enum(PUBLISHING_PLATFORMS), destinationId: z.string().min(1).max(200) });
export const deliverySchema = z.object({
  youtube: statsSeoSchema.optional(),
  requestId: z.string().uuid(),
  channelId: z.string().min(1),
  mode: z.enum(["library", "now", "schedule"]),
  targets: z.array(target).max(3),
  consent: z.boolean(),
  aiGenerated: z.boolean(),
}).refine(d => d.mode === "library" ? !d.targets.length :
  d.consent && d.targets.length > 0 && new Set(d.targets.map(t => t.platform)).size === d.targets.length);

export type StatsDelivery = z.infer<typeof deliverySchema>;
export type StatsChannel = {
  id: string;
  name: string;
  slots: string[];
  destinations: { platform: StatsDelivery["targets"][number]["platform"]; id: string | null; name: string }[];
};
