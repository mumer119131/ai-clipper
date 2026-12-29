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
assert(!statsSounds({ ...base, podiumSounds: false }).some(cue => ["build.wav", "reveal.wav"].includes(cue.file)));
const podium = statsTimeline(base).slice(-3);
const effects = statsSounds(base);
assert.equal(effects.filter(cue => cue.file === "reveal.wav").length, 1);
for (const place of podium.slice(0, 2)) {
  assert.deepEqual(effects.filter(cue => cue.frame === place.end).map(cue => cue.file), ["tick.wav"]);
}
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
  assert.equal(cues.find(c => c.file === "reveal.wav").frame, winner.end);
  assert.equal(cues.find(c => c.file === "build.wav")?.frame, data.winnerSuspense ? winner.end - 30 : undefined);
  assert.equal(cues.filter(c => c.file === "click.wav" && c.frame > outroStart(data)).length, 2);
  assert(cues.every(c => c.frame < statsFrames(data)));
  assert.equal(new Set(cues.map(c => c.frame)).size, cues.length);
}
console.log("PASS: all 16 countdown combinations, comparisons, ties and audio timing");

const custom = statsSchema.parse({ ...base, items: items.map((item, index) =>
  index === 19 ? { ...item, fact: "The highest value in this countdown." } : item) });
const winningFact = statsTimeline(custom).at(-1);
assert.equal(winningFact.end, statsTimeline(base).at(-1).end);
assert.equal(winningFact.fact, custom.items[19].fact);
assert(statsFrames(custom) > statsFrames(base));
assert.equal(statsFrames({ ...custom, showFacts: false }), statsFrames(base));
const factFrame = frame => renderToStaticMarkup(React.createElement(StatsFrame, { frame, data: custom, picture: () => null }));
assert(!factFrame(winningFact.end - 1).includes(winningFact.fact));
assert(factFrame(winningFact.end + 7).includes(winningFact.fact));
const auto = { ...custom, autoFacts: true };
for (const [factFrequency, count] of [["every", 20], ["third", 6], ["fifth", 4], ["random", 5]]) {
  const data = { ...auto, factFrequency };
  const entries = statsTimeline(data);
  assert.equal(entries.filter(entry => entry.fact).length, count);
  assert.deepEqual(entries, statsTimeline(data));
  assert(entries.slice(0, -1).every(entry => !entry.fact.includes("Country19")));
  assert.equal(statsSounds(data).find(c => c.file === "reveal.wav").frame, entries.at(-1).end);
}
const { deliverySchema } = load("../src/lib/stats-delivery.ts");
const delivery = { channelId: "default", requestId: "bf86400f-362e-4f16-9417-bf766e1828e9", mode: "schedule",
  targets: [{ platform: "youtube", destinationId: "demo" }], consent: true, aiGenerated: false };
assert(deliverySchema.safeParse(delivery).success);
for (const changes of [{ consent: false }, { targets: [] }, { mode: "library" }, { targets: [...delivery.targets, ...delivery.targets] }]) {
  assert.equal(deliverySchema.safeParse({ ...delivery, ...changes }).success, false);
}
assert(!("delivery" in statsSchema.parse({ ...base, delivery })));
console.log("PASS: fact placement, reading time, spoiler protection, delivery and consent");

assert.equal(base.cameraStyle, "comparison");
const climb = statsSchema.parse({ ...custom, cameraStyle: "climb" });
assert.deepEqual(statsTimeline(climb), statsTimeline(custom));
assert.deepEqual(statsSounds(climb), statsSounds(custom));
const shot = frame => renderToStaticMarkup(React.createElement(StatsFrame, { frame, data: climb, picture: () => null }));
const heights = frame => Array.from(shot(frame).matchAll(/left:-13cqw;width:26cqw;height:([\d.]+)cqw/g), m => Number(m[1]));
const first = statsTimeline(climb)[0];
const world = heights(first.start + 2);
assert.equal(world.length, items.length);
assert.deepEqual(heights(winningFact.end), world);
assert(Math.abs(world[0] / world.at(-1) - items[0].value / items.at(-1).value) < 1e-8);
assert(!shot(first.end).includes("Country19"));
assert(!shot(winningFact.end - 1).includes("Country19"));
assert(shot(winningFact.end).includes("Country19"));
assert(shot(winningFact.end + 7).includes(winningFact.fact));
assert.equal((shot(outroStart(climb) - 15).match(/Country\d+/g) ?? []).length, items.length);
console.log("PASS: fixed tower heights, proportional scale, suspense, facts and full overview");

const towerHeights = (data, frame) => Array.from(
  renderToStaticMarkup(React.createElement(StatsFrame, { frame, data, picture: () => null }))
    .matchAll(/left:-13cqw;width:26cqw;height:([\d.e+-]+)cqw/g), m => Number(m[1]));
const secondEnd = statsTimeline(base)[1].end;
const manual = { ...base, manualScale: true, comparisonHeight: 50 };
const pair = towerHeights(base, secondEnd);
assert.equal(pair.length, 2);
assert.deepEqual(towerHeights(manual, secondEnd), pair.map(height => height / 2));
const locked = towerHeights({ ...manual, fixedComparisonScale: true }, secondEnd);
assert(Math.abs(locked[1] / pair[1] - .5 * items[1].value / items.at(-1).value) < 1e-8);
const tall = { ...climb, manualScale: true, climbHeight: 200 };
assert.deepEqual(towerHeights(tall, first.end), world.map(height => height * 2));
assert.deepEqual(towerHeights(tall, outroStart(climb) - 15), heights(outroStart(climb) - 15));
assert(!statsSchema.safeParse({ ...base, climbHeight: 251 }).success);
assert(!statsSchema.safeParse({ ...base, comparisonHeight: 0 }).success);
console.log("PASS: manual tower scale, fixed comparisons and automatic overview");

const { statsPresetSchema, renderStatsSchema, raceSchema } = load("../src/lib/stats.ts");
const logo = "data:image/webp;base64,UklGRg==";
const branded = { ...climb, channelName: "StatRise", channelLogo: logo };
const style = statsPresetSchema("tower").parse({ ...branded, delivery, youtube: { title: "Other" } });
assert.equal(style.channelLogo, logo);
assert.equal(style.channelName, "StatRise");
assert.equal(style.cameraStyle, "climb");
for (const key of ["items", "title", "unit", "source", "delivery", "youtube"]) assert(!(key in style));
assert(!renderStatsSchema.safeParse({ ...branded, channelLogo: "https://example.com/logo.png" }).success);
const brandedRace = raceSchema.parse({ ...require("../public/stats/population.json"), channelLogo: logo, channelName: "StatRise", subscribeAnimation: "buttons" });
const raceStyle = statsPresetSchema("race").parse(brandedRace);
assert(!("years" in raceStyle || "items" in raceStyle || "source" in raceStyle || "cameraStyle" in raceStyle));
assert.equal(raceStyle.channelLogo, logo);
for (const data of [branded, brandedRace]) {
  for (const frame of [Math.floor(statsFrames(data) / 2), statsFrames(data) - 10]) {
    const html = renderToStaticMarkup(React.createElement(StatsFrame, { frame, data, picture: src => src === logo ? "BRAND_LOGO" : null }));
    assert(html.includes("StatRise") && html.includes("BRAND_LOGO"));
  }
}
console.log("PASS: channel branding in both studios, preset isolation and end screens");
