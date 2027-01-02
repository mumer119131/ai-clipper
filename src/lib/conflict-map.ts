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

export function hookParts(data: ConflictMap) {
  if (data.hook?.trim()) return { lead: "", question: data.hook.trim() };
  const count = new Set(data.items.map((item) => item.name)).size;
  const years = data.items.at(-1)!.year - data.items[0].year;
  const actor =
    (["United States", "United Kingdom", "Netherlands", "Philippines"].includes(data.actor) ? "the " : "") + data.actor;
  const lead = count > 1 ? count + " countries. " : "";
  const span = years > 1 ? years + " years. " : "";
  return { lead: (lead + span).trim(), question: "Where did " + actor + " use military force?" };
}

export function openingHook(data: ConflictMap) {
  const { lead, question } = hookParts(data);
  return [lead, question].filter(Boolean).join(" ");
}

export function mapPlan(data: ConflictMap) {
  const hook = openingHook(data);
  const seconds = data.narration
    ? Math.max(4, hook.length / 14 + 0.7, hook.split(/\s+/).length * 0.39 + 0.6)
    : Math.max(3, hook.length / 18);
  const intro = data.mapIntro ? Math.ceil(seconds * 30) : 0;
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
      text: openingHook(data),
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
