import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const modules = fileURLToPath(new URL("../node_modules/.pnpm/", import.meta.url));
const dir = readdirSync(modules).find((name) => name.startsWith("jiti@"));
const { createJiti } = require(modules + dir + "/node_modules/jiti/lib/jiti.cjs");
const load = createJiti(import.meta.url, { jsx: true });
const { scaleSchema, statsFrames, statsSounds, statsPresetSchema } = load("../src/lib/stats.ts");
const { scalePlan, scaleView, factors, meters, models } = load("../src/lib/true-scale.ts");
const { statsSeo, statsSeoSchema } = load("../src/lib/stats-seo.ts");
const { StatsFrame } = load("../remotion/StatsFrame.tsx");
const sample = scaleSchema.parse(require("../public/stats/true-scale.json"));
const frame = (data, frame) =>
  renderToStaticMarkup(React.createElement(StatsFrame, { data, frame, picture: () => null }));
const plan = scalePlan(sample);
assert.equal(models.length, 12);
assert.equal(plan.lines.length, sample.items.length + 2);
assert.equal(plan.stages[5].height, 3474000);
assert.match(frame(sample, 0), /How far back/);
assert.match(frame(sample, plan.stages[6].end - 1), /12,800 km/);
assert.match(frame(sample, plan.final + 1), /From first to last/);
assert.match(frame(sample, plan.end - 1), /smaller than one pixel/);
const lineup = scalePlan({
  ...sample,
  items: Array.from({ length: 24 }, (_, i) => ({ name: String(i), model: "cube", size: 100 + i, measure: "m" })),
});
const recap = scaleView(lineup, lineup.end - 1);
for (const stage of lineup.stages) {
  assert.ok(recap.screenX(stage.x - stage.height / 2) > 0);
  assert.ok(recap.screenX(stage.x + stage.height / 2) < 100);
}
assert.ok(statsSeoSchema.parse(statsSeo(sample)));
for (const [i, line] of plan.lines.entries())
  assert.ok(line.frame < line.until && line.until <= (plan.lines[i + 1]?.frame ?? plan.end));
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + " != " + b);
for (const [i, s] of plan.stages.entries()) {
  const settled = scaleView(plan, s.end - 1);
  close(settled.scale, s.scale);
  assert.ok(settled.screenX(s.x) > 0 && settled.screenX(s.x) < 100);
  if (!i) continue;
  const prev = plan.stages[i - 1];
  const last = scaleView(plan, s.start - 1),
    next = scaleView(plan, s.start);
  close(next.scale, last.scale);
  close(next.screenX(prev.x), last.screenX(prev.x));
  for (let f = s.start; f < s.end; f++) {
    const v = scaleView(plan, f);
    close(v.screenX(s.x) - v.screenX(prev.x), (s.x - prev.x) * v.scale);
    close((s.height * v.scale) / (prev.height * v.scale), s.ratio);
  }
}
const off = {
  ...sample,
  narration: false,
  opening: false,
  finalComparison: false,
  subscribeAnimation: "none",
  soundEffects: false,
  podiumSounds: false,
  showSize: false,
  showRatio: false,
};
assert.equal(statsFrames(off), 30 * (9 * off.holdSeconds + 8 * off.travelSeconds));
assert.deepEqual(statsSounds(off), []);
assert.deepEqual(scalePlan(off).lines, []);
assert.doesNotMatch(frame(off, 0), /1.8 m/);
const preset = statsPresetSchema("scale").parse(sample);
for (const k of ["title", "source", "hook", "closing", "items", "trueScale"]) assert(!(k in preset));
const obj = (name, size, measure) => ({ name, size, measure, model: "cube" });
const data = scaleSchema.parse({ ...off, items: [obj("One", 12, "cm"), obj("Two", 1, "ft"), obj("Three", 1, "mi")] });
close(meters(data.items[0]), 0.12);
close(meters(data.items[1]), 0.3048);
close(meters(data.items[2]), 1609.344);
for (const [measure, x] of Object.entries(factors)) close(meters(obj("A", 1, measure)), x);
for (const items of [
  [],
  [obj("A", 1, "m")],
  [obj("A", 1, "km"), obj("B", 5, "ft")],
  [obj("A", 0, "m"), obj("B", 2, "m")],
  [obj("A", 1, "m"), obj("a", 2, "m")],
])
  assert(!scaleSchema.safeParse({ ...sample, items }).success);
console.log("PASS True Scale camera continuity, mixed units, ratios, timing, effects, presets and metadata");
