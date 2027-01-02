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
const { mapSchema, statsPresetSchema, statsFrames, statsSounds } = load("../src/lib/stats.ts");
const { mapPlan, mapCommentary, countryNames, coordinates } = load("../src/lib/conflict-map.ts");
const { statsSeo, statsSeoSchema } = load("../src/lib/stats-seo.ts");
const { StatsFrame } = load("../remotion/StatsFrame.tsx");
const sample = mapSchema.parse(require("../public/stats/conflict-map.json"));
const land = require("../remotion/map-borders.json");
assert.deepEqual(Object.keys(land).sort(), countryNames);
for (const name of countryNames) {
  const [x, y] = coordinates(name);
  assert.ok(Math.abs(x) <= 180 && Math.abs(y) <= 90);
}
const plan = mapPlan(sample);
assert.equal(plan.events.length, 6);
const lines = mapCommentary(sample);
assert.equal(lines.length, 8);
assert.match(lines[0].text, /United States/);
assert.match(lines[0].text, /6 countries. 31 years/);
const custom = { ...sample, hook: "What connects these places?" };
assert.equal(mapCommentary(custom)[0].text, custom.hook);
assert.equal(mapCommentary(custom)[0].until, mapPlan(custom).events[0].start);
assert.equal(mapCommentary({ ...custom, mapIntro: false })[0].text, plan.events[0].text);
assert.ok(mapPlan({ ...custom, hook: "a".repeat(90) }).intro > mapPlan(custom).intro);
for (const e of plan.events) {
  assert.ok(e.start < e.impact && e.impact < e.end);
  assert.equal(e.start, plan.events[e.index - 1]?.end ?? plan.intro);
  assert.ok(statsSounds(sample).some((s) => s.frame === e.impact && s.file === "map-impact.wav"));
  assert.equal(lines[e.index + 1].until, e.end);
  assert.ok(lines[e.index + 1].text.includes(e.item.caption));
}
assert.equal(statsFrames(sample), plan.end);
const frame = (data, frame) =>
  renderToStaticMarkup(React.createElement(StatsFrame, { data, frame, picture: () => null }));
// Keep the header below the platform overlay in all three scenes.
for (const at of [0, plan.events[0].impact, plan.final]) {
  assert.match(frame(sample, at), /top:12\.5%/);
}
assert.ok(frame(custom, 0).includes(custom.hook));
assert.ok(frame({ ...custom, narration: false }, 15).includes(custom.hook));
assert.ok(!frame(custom, mapPlan(custom).intro).includes(custom.hook));
assert.match(frame(sample, plan.events[0].impact), /Libya/);
assert.match(frame(sample, plan.final), /6 countries/);
const muted = {
  ...sample,
  mapIntro: false,
  mapSummary: false,
  showCaption: false,
  narration: false,
  soundEffects: false,
  podiumSounds: false,
};
assert.doesNotMatch(frame(muted, 45), /aircraft bombed/);
assert.equal(statsFrames(muted), 6 * 6 * 30);
assert.deepEqual(statsSounds(muted), []);
assert.deepEqual(mapCommentary(muted), []);
const style = statsPresetSchema("map").parse(sample);
for (const k of ["items", "source", "actor", "reference", "title", "hook", "map"]) assert.ok(!(k in style));
assert.ok(style.showBomb);
const seo = statsSeoSchema.parse(statsSeo(sample));
assert.ok(seo.description.includes(sample.reference));
assert.ok(seo.description.includes(sample.items.at(-1).citation));
for (const bad of [
  { hook: "x".repeat(91) },
  { items: [] },
  { actor: "Libya" },
  { actor: "Unknown" },
  { items: [...sample.items].reverse() },
  { reference: "file:///foo" },
  { items: [{ ...sample.items[0], image: "invalid" }] },
]) {
  assert.ok(!mapSchema.safeParse({ ...sample, ...bad }).success);
}
console.log("PASS: map geometry, dates, sound cues, narration, switches, presets, metadata and validation");
