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
const { quizSchema, renderQuizSchema, statsPresetSchema, statsFrames, statsSounds } = load("../src/lib/stats.ts");
const { quizPlan, quizCommentary } = load("../src/lib/higher-lower.ts");
const { statsSeo, statsSeoSchema } = load("../src/lib/stats-seo.ts");
const { StatsFrame } = load("../remotion/StatsFrame.tsx");
const sample = quizSchema.parse(require("../public/stats/higher-lower.json"));
const data = { ...sample, narration: true, channelName: "Sample brand" };
const plan = quizPlan(data);
const frame = (data, frame) =>
  renderToStaticMarkup(React.createElement(StatsFrame, { data, frame, picture: () => "FlagIcon" }));
assert.equal(plan.questions.length, 6);
assert.equal(plan.questions[0].level, "Easy");
assert.equal(plan.questions.at(-1).level, "Hard");
const reversed = [...data.items].reverse();
assert.equal(quizPlan({ ...data, items: reversed }).questions[0].reference.name, "Italy");
assert.equal(quizPlan({ ...data, items: reversed, increasingDifficulty: false }).questions[0].reference.name, "India");
const lines = quizCommentary(data);
assert.equal(lines.length, 14);
assert.equal(lines[0].text, "Population quiz, 2023. Higher or lower?");
assert.equal(lines[1].text, "Is Italy's population higher or lower?");
assert.match(quizCommentary({ ...data, quizIntro: false })[0].text, /population/);
const views = quizCommentary({ ...data, title: "Video views", unit: "Views" });
assert.match(views[0].text, /Video views/);
assert.match(views[1].fallback, /Views/);
for (const q of plan.questions) {
  assert.equal(
    lines.find((l) => l.frame === q.reveal).text,
    q.challenger.value > q.reference.value ? "Higher!" : "Lower!",
  );
  assert.equal(lines.find((l) => l.frame === q.start + 1).until, q.reveal);
  const value = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 }).format(
    q.challenger.value,
  );
  assert.ok(!frame(data, q.reveal - 1).includes(value));
  assert.ok(frame(data, q.reveal).includes(value));
}
assert.match(frame(data, plan.final), /Comment your score/);
assert.equal(quizCommentary({ ...data, spokenAnswers: false }).length, 8);
assert.equal(quizCommentary(sample).length, 0);
const bare = {
  ...data,
  quizIntro: false,
  guessSeconds: 2,
  scorePrompt: false,
  countdown: false,
  showProgress: false,
  difficultyLabels: false,
  branding: false,
  showImages: false,
  animateAnswer: false,
  soundEffects: false,
  podiumSounds: false,
};
assert.equal(quizPlan(bare).guess, 90);
assert.equal(quizPlan({ ...bare, narration: false }).guess, 60);
assert.equal(statsFrames({ ...bare, subscribeAnimation: "none" }), 6 * 150);
assert.deepEqual(statsSounds(bare), []);
assert.doesNotMatch(frame(bare, 5), /FlagIcon|Easy|Round 1|Sample brand|conic-gradient/);
assert.match(frame(data, plan.intro + 5), /FlagIcon/);
assert.ok(statsSeoSchema.safeParse(statsSeo(data)).success);
assert.deepEqual(statsSeo({ ...data, autoSeo: false }).tags, []);
const preset = statsPresetSchema("quiz").parse(data);
for (const field of ["title", "unit", "source", "items", "quiz"]) assert.ok(!(field in preset));
assert.equal(preset.narration, true);
assert.ok(!renderQuizSchema.safeParse(data).success);
assert.ok(
  renderQuizSchema.safeParse({ ...data, items: data.items.map(({ name, value }) => ({ name, value })) }).success,
);
const pair = [
  { name: "A", value: 20 },
  { name: "B", value: 21 },
];
assert.ok(quizSchema.safeParse({ ...data, items: Array(10).fill(pair).flat() }).success);
for (const items of [
  pair.slice(1),
  [pair[0], { name: "B", value: 20 }],
  [pair[0], { name: "a", value: 21 }],
  Array(11).fill(pair).flat(),
]) {
  assert.ok(!quizSchema.safeParse({ ...data, items }).success);
}
console.log("Higher or Lower tests passed.");
