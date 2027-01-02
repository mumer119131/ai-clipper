import countries from "./map-countries.json";
import type { ConflictMap } from "./stats";

export const countryNames = Object.keys(countries);
export const coordinates = (name: string) => countries[name as keyof typeof countries] as [number, number];
export const mapActions = [
  "Airstrike",
  "Missile strike",
  "Invasion",
  "Raid",
  "Shelling",
  "Military operation",
] as const;

export function mapPlan(data: ConflictMap) {
  const intro = data.mapIntro ? (data.narration ? Math.max(150, Math.ceil((data.actor.length + 50) * 2.6)) : 81) : 0;
  let cursor = intro;
  const events = data.items.map((item, index) => {
    const start = cursor;
    const text = item.year + ". " + item.name + ". " + item.caption;
    const duration = Math.ceil(
      30 * Math.max(data.eventSeconds, data.narration ? Math.max(5, text.length / 13 + 1) : 0),
    );
    cursor += duration;
    return {
      item,
      index,
      text,
      start,
      duration,
      impact: start + Math.min(45, Math.floor(duration * 0.42)),
      end: cursor,
    };
  });
  return { intro, events, final: cursor, end: cursor + (data.mapSummary ? 120 : 0) };
}

export function mapCommentary(data: ConflictMap) {
  if (!data.narration) return [];
  const plan = mapPlan(data);
  const lines = plan.events.map((e) => ({ frame: e.start + 2, text: e.text, until: e.end }));
  if (plan.intro)
    lines.unshift({
      frame: 1,
      text:
        "Where did " +
        (["United States", "United Kingdom", "Netherlands", "Philippines"].includes(data.actor) ? "the " : "") +
        data.actor +
        " use military force? Let’s start in " +
        data.items[0].year +
        ".",
      until: plan.intro,
    });
  if (data.mapSummary)
    lines.push({ frame: plan.final + 1, text: "These are selected events, not a complete history.", until: plan.end });
  return lines;
}

export function mapSounds(data: ConflictMap) {
  const plan = mapPlan(data);
  return plan.events.flatMap((e) => [
    ...(data.soundEffects ? [{ frame: e.start, file: "title-swish.wav", duration: 21 }] : []),
    ...(data.podiumSounds ? [{ frame: e.impact, file: "map-impact.wav", duration: 22 }] : []),
  ]);
}
