import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const modules = fileURLToPath(new URL("../node_modules/.pnpm/", import.meta.url));
const dir = readdirSync(modules).find(name => name.startsWith("jiti@"));
const { createJiti } = require(modules + dir + "/node_modules/jiti/lib/jiti.cjs");
const load = createJiti(import.meta.url, { jsx: true });
const { statsSeo, statsSeoSchema, tagCost } = load("../src/lib/stats-seo.ts");
const { deliverySchema } = load("../src/lib/stats-delivery.ts");
const { statsSchema, raceSchema, sampleStats } = load("../src/lib/stats.ts");
const race = raceSchema.parse(require("../public/stats/population.json"));
const timeline = statsSeo(race);
assert.equal(timeline.title, "Top 10 Most Populated Countries (1960–2023) | Bar Chart Race");
assert(timeline.description.includes(race.source));
assert(timeline.tags.includes("India vs China"));
assert(timeline.tags.includes("population comparison"));
assert(!timeline.description.includes("3D"));
const tower = statsSeo({ ...sampleStats, channelName: "StatRise", items: [...sampleStats.items].reverse() });
assert.equal(tower.title, "Top 5 Most Subscribed Creators | 3D Comparison");
assert(tower.description.includes("8.5M to 87M subscribers"));
assert(tower.description.includes("Subscribe to StatRise"));
assert(!tower.description.includes("Data source"));
assert(tower.tags.includes("Sky Studio vs Orbit"));
const custom = statsSchema.parse({ ...sampleStats, title: "Top 5 Creators in 2024", source: "Creator survey" });
assert.equal(statsSeo(custom).title,"Top 5 Creators in 2024 | 3D Comparison");
assert(statsSeo(custom).description.includes("Creator survey"));
for (const seo of [timeline, tower, statsSeo({ ...race, title: "X".repeat(54), unit: "A".repeat(25) })]) {
  assert(statsSeoSchema.safeParse(seo).success);
  assert(tagCost(seo.tags) <= 500);
  assert.equal(new Set(seo.tags.map(t => t.toLowerCase())).size,seo.tags.length);
}
const plan = { requestId: "bf86400f-362e-4f16-9417-4e4acffb09b9", mode: "library", channelId: "default", consent: false, aiGenerated: false, targets: [] };
const youtube = { ...tower, title: "Custom title" };
assert.deepEqual(deliverySchema.parse({ ...plan, youtube }).youtube, youtube);
assert(deliverySchema.safeParse(plan).success);
for (const changes of [{title: " "}, {tags: Array(16).fill("test")}, {tags: Array(12).fill("x".repeat(50))}, {description: "😀".repeat(1300)}]) {
  assert(!deliverySchema.safeParse({ ...plan, youtube: { ...youtube, ...changes } }).success);
}
console.log("PASS: Stats metadata, timelines, sources, tag limits, overrides and delivery validation");
