import type { YoutubeMetrics } from "./youtube-metrics";
import type { RenderSnapshot } from "./quality";

export const OPENING_LABELS: Record<string, string> = {
  direct: "Direct", "cold-open": "Cold open", narration: "Narration", "cold-open-narration": "Cold open + narration",
};

export function performanceGroups(rows: { snapshot: RenderSnapshot | null; metrics: YoutubeMetrics }[], dimension: string) {
  const groups = new Map<string, { name: string; clips: number; views: number; engagedViews: number; watchClips: number; weightedRetention: number; weight: number }>();
  for (const { snapshot, metrics } of rows) {
    const seconds = snapshot?.duration;
    const name = dimension === "length"
      ? seconds === undefined ? "Unknown duration" : seconds <= 30 ? "Up to 30 seconds" : seconds <= 60 ? "31–60 seconds" : "Over 60 seconds"
      : dimension === "preset"
        ? snapshot?.settings.presetName || (snapshot ? "Custom settings" : "Unknown preset")
        : snapshot ? OPENING_LABELS[snapshot.settings.opening] ?? "Unknown opening" : "Unknown opening";
    const group = groups.get(name) ?? { name, clips: 0, views: 0, engagedViews: 0, watchClips: 0, weightedRetention: 0, weight: 0 };
    group.clips++;
    group.views += metrics.views ?? 0;
    group.engagedViews += metrics.engagedViews ?? 0;
    if (metrics.engagedViews !== null) group.watchClips++;
    const weight = metrics.engagedViews ?? 0;
    if (metrics.averageViewPercentage !== null && weight > 0) {
      group.weightedRetention += metrics.averageViewPercentage * weight;
      group.weight += weight;
    }
    groups.set(name, group);
  }
  return [...groups.values()].map((group) => ({
    ...group, retention: group.weight ? group.weightedRetention / group.weight : null,
  })).sort((a, b) => (b.retention ?? -1) - (a.retention ?? -1));
}
