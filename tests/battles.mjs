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
const { battleSchema, renderBattleSchema, statsPresetSchema, statsFrames, statsSounds, outroStart } = load("../src/lib/stats.ts");
const { battlePlan, battleCommentary, roundWinner } = load("../src/lib/battle.ts");
const { statsSeo, statsSeoSchema } = load("../src/lib/stats-seo.ts");
const { StatsFrame } = load("../remotion/StatsFrame.tsx");
const sample = battleSchema.parse(require("../public/stats/battle.json"));
const plan = battlePlan(sample);
assert.deepEqual(plan.score, [2,3]);
assert.equal(plan.winner, 1);
assert.deepEqual(plan.rounds[4].before, [2,2]);
assert.equal(roundWinner({left:0,right:3,lowerWins:true}),0);
assert.equal(roundWinner({left:3,right:0,lowerWins:true}),1);
assert.equal(roundWinner({left:0,right:0,lowerWins:true}),null);
const html = (data,frame) => renderToStaticMarkup(React.createElement(StatsFrame,{data, frame, picture: () => "PHOTO"}));
assert(html(sample, 16).includes("VS"));
assert(html(sample, plan.rounds[0].reveal-1).includes("Who takes the point?"));
assert(!html(sample, plan.rounds[0].reveal-1).includes("93.22M"));
assert(html(sample, plan.rounds[0].reveal+12).includes("Japan +1"));
assert(html(sample, plan.final+20).includes("VICTORY"));
assert(statsSounds(sample).every(cue=>cue.frame>=0 && cue.frame<statsFrames(sample)));
assert.equal(statsSounds(sample).filter(cue=>cue.file==="click.wav").length,2);
assert(!renderBattleSchema.safeParse(sample).success);
const basic = battleSchema.parse({title:"Sprint", items:[{name:"Red"},{name:"Blue"}],
  rounds:[{label:"Time",left:0,right:10,lowerWins:true},{label:"Speed",left:0,right:5},{label:"Points",left:0,right:0}]});
assert(renderBattleSchema.safeParse(basic).success);
assert.deepEqual(battlePlan(basic).score,[1,1]);
assert(html(basic,battlePlan(basic).final+24).includes("DRAW"));
assert(!html(basic,battlePlan(basic).rounds[2].reveal+6).includes("NaN"));
for (const change of [{items:[{name:"A"}]}, {items:[{name:"A"},{name:"a"}]}, {rounds:[]}, {rounds:[{label:"X",left:-1,right:4}]}]) {
  assert(!battleSchema.safeParse({...basic,...change}).success);
}
const plain = {...sample, vsIntro:false, multipleRounds:false, showImages:false, liveScore:false, branding:false,
  channelName:"Test Brand", roundWinners:false, roundSuspense:false, animatedBars:false, finalResult:false,
  soundEffects:false, podiumSounds:false, subscribeAnimation:"none", autoSeo:false};
assert.equal(statsFrames(plain),120);
assert.deepEqual(battlePlan(plain).score,[1,0]);
assert.deepEqual(statsSounds(plain),[]);
assert.equal(battlePlan(plain).rounds[0].reveal,0);
assert(!/PHOTO|Test Brand|VICTORY|Japan \+1/.test(html(plain,45)));
assert.deepEqual(statsSeo(plain).tags,[]);
assert(statsSeoSchema.safeParse(statsSeo(sample)).success);
assert(statsSeo(sample).title.includes("Japan vs Brazil"));
const voiced = {...sample,narration:true,secondsPerRound:2};
assert.equal(battleCommentary(voiced).length,7);
assert.equal(battlePlan(voiced).duration,120);
assert(battleCommentary(voiced).every(line=>line.frame<outroStart(voiced)));
const preset = statsPresetSchema("battle").parse(voiced);
assert(preset.narration && !("items" in preset || "rounds" in preset || "title" in preset || "source" in preset));
console.log("PASS: battles, score, draws, suspense, timing, controls, presets, narration and SEO");
