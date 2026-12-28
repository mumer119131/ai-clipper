import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const modules = fileURLToPath(new URL("../node_modules/.pnpm/", import.meta.url));
const dir = readdirSync(modules).find(name => name.startsWith("jiti@"));
const { createJiti } = require(modules + dir + "/node_modules/jiti/lib/jiti.cjs");
const load = createJiti(import.meta.url, { jsx: true });
const { comparisonLabel, statsTimeline, statsSounds, statsSchema, rankingQuestion, statsFrames, outroStart } = load("../src/lib/stats.ts");
const { StatsFrame } = load("../remotion/StatsFrame.tsx");
const items = [716,841,877,924,1016,1128,1168,1184,1231,1319,1355,1440,1757,2128,2375,2552,2857,3473,14161,14639]
  .map((value, i) => ({ name: "Country" + i, value: value * 100000 }));
const base = statsSchema.parse({ title: "Population", unit: "People", items, subscribeAnimation: "buttons" });
assert.equal(rankingQuestion(items), "Which two pass 1B?");
assert.equal(comparisonLabel(84100000, 71600000), "+12.5M");
assert.equal(comparisonLabel(1416100000, 347300000), "4.08×");
assert.equal(comparisonLabel(10, 10), "Tied");
const tie = { ...base, items: [items[0], items[0]] };
assert.equal(statsTimeline(tie).at(-1).suspense, false);
assert(!statsSounds({ ...base, podiumSounds: false }).some(cue => cue.file === "roll.wav"));
for (let mask = 0; mask < 16; mask++) {
  const data = { ...base, curiosityHook: !!(mask & 1), dynamicPacing: !!(mask & 2),
    liveComparisons: !!(mask & 4), winnerSuspense: !!(mask & 8) };
  const timeline = statsTimeline(data);
  const winner = timeline.at(-1);
  const render = frame => renderToStaticMarkup(React.createElement(StatsFrame, { frame, data, picture: () => null }));
  assert.equal(render(20).includes("Which two"), data.curiosityHook);
  assert.equal(timeline[0].next - timeline[0].start, data.dynamicPacing ? 36 : 60);
  assert.equal(render(timeline[1].end).includes("+12.5M"), data.liveComparisons);
  assert.equal(render(winner.end - 1).includes("Country19"), !data.winnerSuspense);
  assert(render(winner.end).includes("Country19"));
  const cues = statsSounds(data);
  assert.equal(cues.find(c => c.file === "winner.wav").frame, winner.end);
  assert.equal(cues.find(c => c.file === "roll.wav")?.frame, data.winnerSuspense ? winner.end - 30 : undefined);
  assert.equal(cues.filter(c => c.file === "click.wav" && c.frame > outroStart(data)).length, 2);
  assert(cues.every(c => c.frame < statsFrames(data)));
  assert.equal(new Set(cues.map(c => c.frame)).size, cues.length);
}
console.log("PASS: all 16 countdown combinations, comparisons, ties and audio timing");
