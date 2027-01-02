import type { TrueScale } from "./stats";
export const models = [
  "person",
  "car",
  "house",
  "rocket",
  "tower",
  "mountain",
  "cube",
  "sphere",
  "moon",
  "earth",
  "jupiter",
  "sun",
] as const;
export type Model = (typeof models)[number];
export type ObjectSize = TrueScale["items"][number];
export const factors = { mm: 0.001, cm: 0.01, m: 1, km: 1000, ft: 0.3048, mi: 1609.344 };
export const meters = (item: ObjectSize) => item.size * factors[item.measure];
export const diameter = (model: Model) => ["sphere", "moon", "earth", "jupiter", "sun"].includes(model);
export const width: Record<Model, number> = {
  person: 0.4,
  car: 3.12,
  house: 1.46,
  rocket: 0.38,
  tower: 0.39,
  mountain: 1.74,
  cube: 1.32,
  sphere: 1,
  moon: 1,
  earth: 1,
  jupiter: 1,
  sun: 1,
};
const units = { mm: "millimeters", cm: "centimeters", m: "meters", km: "kilometers", ft: "feet", mi: "miles" };
export const sizeText = (item: ObjectSize) =>
  item.size.toLocaleString("en-US", { maximumSignificantDigits: 12 }) + " " + item.measure;
export const multiplier = (n: number) =>
  n.toLocaleString("en-US", {
    maximumSignificantDigits: 3,
    notation: n >= 1e15 ? "scientific" : n >= 1e5 ? "compact" : "standard",
  }) + "×";
export function scalePlan(data: TrueScale) {
  const lines: { frame: number; text: string; until: number }[] = [];
  let frame = 0;
  function section(seconds: number, words: string, delay = 0) {
    const start = frame;
    const spoken = data.narration && words;
    frame += Math.ceil(
      30 *
        (spoken
          ? Math.max(seconds, delay / 30 + Math.max(words.length / 13, words.split(/\s+/).length * 0.43) + 0.8)
          : seconds),
    );
    if (spoken) lines.push({ frame: start + delay + 2, text: words, until: frame });
    return start;
  }
  const hook = data.hook || "How big is " + data.items.at(-1)!.name + " compared with " + data.items[0].name + "?";
  if (data.opening) section(3, hook);
  let x = 0,
    lastWidth = 0,
    lastHeight = 0;
  const stages = data.items.map((item, i) => {
    const height = meters(item),
      w = height * width[item.model],
      gap = height * 0.12;
    if (i) x += lastWidth / 2 + gap + w / 2;
    const span = w + (i ? gap + lastWidth : 0);
    // Orthographic camera. Only the field of view changes, never the size ratios.
    const scale = Math.min(70 / height, 82 / span);
    const center = x - (span - w) / 2;
    const ratio = i ? height / lastHeight : 1;
    lastWidth = w;
    lastHeight = height;
    const move = i ? Math.round(data.travelSeconds * 30) : 0;
    const unit =
      item.size === 1 ? (item.measure === "ft" ? "foot" : units[item.measure].slice(0, -1)) : units[item.measure];
    const words =
      item.speech || item.name + ". " + item.size + " " + unit + (diameter(item.model) ? " across." : " tall.");
    const start = section(data.holdSeconds + move / 30, words, Math.round(move * 0.65));
    return { item, x, height, scale, center, ratio, start, move, end: frame };
  });
  const final = frame;
  if (data.finalComparison)
    section(
      3.5,
      data.closing || "From " + data.items[0].name + " to " + data.items.at(-1)!.name + ". All at the same scale.",
    );
  return { stages, final, end: frame, lines, hook };
}
export function scaleView(plan: ReturnType<typeof scalePlan>, frame: number) {
  const index = Math.max(
    0,
    plan.stages.findLastIndex((s) => frame >= s.start),
  );
  const current = plan.stages[index],
    prev = plan.stages[index - 1] ?? current;
  const t = current.move ? Math.min(1, Math.max(0, (frame - current.start) / current.move)) : 1;
  const f = t * t * (3 - 2 * t);
  const scale = prev.scale * Math.pow(current.scale / prev.scale, f);
  // Interpolate the old focus in screen space to avoid overshooting across huge jumps.
  const anchor = (prev.x - prev.center) * prev.scale * (1 - f) + (prev.x - current.center) * current.scale * f;
  // Ease back to include the full lineup during the first-to-last comparison.
  const first = plan.stages[0];
  const left = first.x - first.height * width[first.item.model] / 2;
  const right = current.x + current.height * width[current.item.model] / 2;
  const recap = plan.end > plan.final ? Math.min(1, Math.max(0, (frame - plan.final) / 30)) : 0;
  const blend = recap * recap * (3 - 2 * recap);
  const viewScale = scale + (Math.min(scale, 82 / (right - left)) - scale) * blend;
  const screenX = (x: number) =>
    49 + (anchor + (x - prev.x) * scale) * (1 - blend) + (x - (left + right) / 2) * viewScale * blend;
  return { index, current, scale: viewScale, screenX, f };
}
export function scaleSounds(data: TrueScale) {
  const plan = scalePlan(data);
  const cues = data.soundEffects
    ? plan.stages.map((s) => ({ frame: s.start, file: "title-swish.wav", duration: 21 }))
    : [];
  if (data.podiumSounds)
    cues.push({ frame: plan.stages.at(-1)!.start + plan.stages.at(-1)!.move, file: "reveal.wav", duration: 30 });
  return cues;
}
