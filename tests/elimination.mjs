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
const { eliminationSchema, renderEliminationSchema, statsFrames, statsSounds, statsPresetSchema } =
  load("../src/lib/stats.ts");
const { eliminationPlan } = load("../src/lib/elimination.ts");
const { statsSeo, statsSeoSchema } = load("../src/lib/stats-seo.ts");
const { StatsFrame } = load("../remotion/StatsFrame.tsx");
const example = eliminationSchema.parse(require("../public/stats/elimination.json"));
const screen = (data, frame) =>
  renderToStaticMarkup(React.createElement(StatsFrame, { data, frame, picture: () => null }));
const plan = eliminationPlan(example);
assert.deepEqual(
  plan.stages.map((s) => s.after.length),
  [12, 5, 2, 1],
);
assert.equal(example.items[plan.winner].name, "Nigeria");
assert.match(screen(example, 0), /Sixteen countries/);
assert.match(screen(example, plan.stages[0].reveal - 12), /16 left/);
assert.match(screen(example, plan.stages[0].reveal + 6), /12 left/);
assert.match(screen(example, plan.final + 22), /Nigeria/);
assert.match(screen(example, plan.final + 22), /Last one standing/);
assert.doesNotMatch(screen({ ...example, celebration: false }, plan.final + 22), /<svg/);
assert.equal(plan.lines.length, 10);
assert.match(plan.lines[3].text, /forty percent/);
assert.match(plan.lines.at(-1).text, /Nigeria/);
for (const [i, line] of plan.lines.entries()) {
  assert.ok(line.frame < line.until && line.until <= (plan.lines[i + 1]?.frame ?? plan.end));
}
assert.ok(statsSeoSchema.safeParse(statsSeo(example)).success);
const style = statsPresetSchema("elimination").parse(example);
for (const k of ["rules", "hook", "title", "items", "source", "elimination"]) assert.ok(!(k in style));
assert.equal(style.showScores, true);
const quiet = {
  ...example,
  narration: false,
  opening: false,
  countdown: false,
  showRemaining: false,
  showScores: false,
  showProgress: false,
  winnerReveal: false,
  showImages: false,
  animateEliminations: false,
  suspenseSounds: false,
  eliminationSounds: false,
  podiumSounds: false,
  soundEffects: false,
};
assert.equal(statsFrames(quiet), 4 * 6 * 30 + statsFrames(example) - plan.end);
assert.deepEqual(statsSounds(quiet), []);
assert.deepEqual(eliminationPlan(quiet).lines, []);
assert.doesNotMatch(screen(quiet, 120), /\d+ left|eliminated|Last one standing|Sixteen countries|>Italy</);
const sounds = statsSounds(example);
assert.equal(new Set(sounds.map((s) => s.frame)).size, sounds.length);
for (const key of ["pass.wav", "build.wav", "reveal.wav", "tick.wav"]) assert.ok(sounds.some((s) => s.file === key));
const small = {
  elimination: true,
  title: "Low wins",
  items: [
    { name: "A", scores: [-1] },
    { name: "B", scores: [1] },
  ],
  rules: [{ label: "Temperature", operator: "lte", threshold: -1 }],
};
assert.equal(eliminationPlan(eliminationSchema.parse(small)).winner, 0);
for (const changes of [
  { items: [] },
  { rules: [] },
  { rules: [{ ...small.rules[0], threshold: -2 }] },
  { rules: [{ ...small.rules[0], threshold: 2 }] },
  { items: [...small.items, { name: "C", scores: [-1] }] },
  { items: [...small.items, { name: "a", scores: [0] }] },
  { items: [...small.items, { name: "C", scores: [0, 1] }] },
])
  assert(!eliminationSchema.safeParse({ ...small, ...changes }).success);
const large = eliminationSchema.parse({
  ...small,
  items: Array.from({ length: 50 }, (_, i) => ({ name: "Player " + i, scores: [i - 1] })),
});
assert.match(screen(large, 0), /Player 49/);
assert(!renderEliminationSchema.safeParse(example).success);
assert(renderEliminationSchema.safeParse(large).success);
console.log("PASS elimination rules, frames, effects, presets, narration and validation");
