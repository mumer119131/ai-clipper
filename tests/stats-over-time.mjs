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
const { raceSchema, renderRaceSchema, raceIntro, raceEnd, statsFrames, statsSounds, outroStart } = load("../src/lib/stats.ts");
const { raceAt } = load("../src/lib/race.ts");
const { StatsFrame } = load("../remotion/StatsFrame.tsx");
const example = raceSchema.parse(require("../public/stats/population.json"));
assert.equal(statsFrames(example), 1050);
const order = frame => raceAt(example, frame).rows.map(({ index }) => example.items[index].name);
assert.equal(order(0)[0], "China");
assert.equal(order(1049)[0], "India");
assert.equal(order(1049).length, 10);
assert(!order(0).includes("Nigeria") && order(1049).includes("Nigeria"));
assert(!renderRaceSchema.safeParse(example).success, "Server accepts embedded images only");
const race = raceSchema.parse({ title: "Test", unit: "points", duration: 10, topN: 2, years: [2000, 2002, 2010],
  subscribeAnimation: "buttons", items: [
    { name: "A", values: [20, 20, 10] }, { name: "B", values: [10, 0, 40] }, { name: "C", values: [5, 10, 0] },
  ] });
assert(renderRaceSchema.safeParse(race).success);
const at = delta => raceAt(race, raceIntro + delta);
assert.equal(at(60).year, 2002);
assert.deepEqual(at(60).rows.map(row => row.index), [0, 2]);
assert.equal(at(180).rows[0].value, 20);
assert(at(20).rows.some(row => row.position > 1 && row.position < 2));
assert.deepEqual(at(300).rows.map(row => row.index), [1, 0]);
const tie = { ...race, items: race.items.map(item => ({ ...item, values: [0, 0, 0] })) };
assert.deepEqual(raceAt(tie, 100).rows.map(row => row.index), [0, 1]);
assert.equal(raceAt(tie, 100).maximum, 1);
for (const years of [[2002,2001,2003], [2000,2000,2003], [2000,2001]]) assert(!raceSchema.safeParse({ ...race, years }).success);
const cues = statsSounds(race);
assert.equal(cues.find(c => c.file === "reveal.wav").frame, raceEnd(race));
assert.equal(cues.filter(c => c.file === "click.wav" && c.frame > outroStart(race)).length, 2);
const render = frame => renderToStaticMarkup(React.createElement(StatsFrame, { data: race, frame, picture: () => null }));
assert(render(raceIntro + 60).includes("2002"));
assert(!render(outroStart(race) + 5).includes("2002"));
console.log("PASS: bar chart race years, changing ranks, interpolated values, ties, validation, audio and outro");
