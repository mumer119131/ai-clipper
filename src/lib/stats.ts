import { scalePlan, scaleSounds, models, meters } from "./true-scale";
import { survivors, eliminationPlan, eliminationSounds } from "./elimination";
import { mapActions, mapPlan, mapSounds, countryNames } from "./conflict-map";
import { quizPlan, quizSounds } from "./higher-lower";
import { battlePlan, battleSounds } from "./battle";
import { racePlan, raceEnd, raceHold, summaryDuration } from "./race-plan";
import { NARRATION_VOICES, DEFAULT_NARRATION_VOICE } from "./narration-voices";
export { raceIntro, raceEnd } from "./race-plan";
import { SUBSCRIBE_ANIMATIONS } from "./subscribe-animation";
import { z } from "zod";

const entry = z.object({
  name: z.string().trim().min(1).max(24),
  value: z.number().positive().max(Number.MAX_SAFE_INTEGER),
  fact: z.string().trim().max(100).optional(),
  image: z.string().trim().max(2048).optional(),
});
export const statsSchema = z.object({
  title: z.string().trim().min(1).max(54),
  unit: z.string().trim().min(1).max(25),
  source: z.string().trim().max(150).default(""),
  manualScale: z.boolean().default(false),
  comparisonHeight: z.number().min(25).max(110).default(100),
  climbHeight: z.number().min(25).max(250).default(100),
  fixedComparisonScale: z.boolean().default(false),
  cameraStyle: z.enum(["comparison", "climb"]).default("comparison"),
  showFacts: z.boolean().default(true),
  autoFacts: z.boolean().default(false),
  factFrequency: z.enum(["every", "third", "fifth", "random"]).default("every"),
  factSeed: z.number().int().nonnegative().max(2147483647).default(1),
  factSeconds: z.number().min(0).max(10).default(0),
  curiosityHook: z.boolean().default(true),
  dynamicPacing: z.boolean().default(true),
  liveComparisons: z.boolean().default(true),
  winnerSuspense: z.boolean().default(true),
  soundEffects: z.boolean().default(true),
  podiumSounds: z.boolean().default(true),
  effectsVolume: z.number().min(0).max(1).default(0.8),
  background: z.enum(["none", "pulse", "custom"]).default("none"),
  backgroundVolume: z.number().min(0).max(1).default(0.25),
  growthFraction: z.number().min(0.4).max(0.95).default(0.77),
  winnerHold: z.number().min(1.5).max(6).default(1.5),
  channelLogo: z.string().max(180000).regex(/^data:image\/(?:webp|png);base64,[a-zA-Z0-9+/]+=*$/).optional(),
  channelName: z.string().max(32).default(""),
  subscribeAnimation: z.enum(SUBSCRIBE_ANIMATIONS).default("none"),
  subscribeDuration: z.number().min(2).max(6).default(3),
  secondsPerItem: z.number().min(1).max(5).default(2),
  items: z.array(entry).min(2).max(25),
});
const raceEntry = entry.pick({ name: true, image: true }).extend({
  values: z.array(z.number().nonnegative().max(Number.MAX_SAFE_INTEGER)).min(2).max(250),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
const raceBase = statsSchema.pick({
  title: true, unit: true, soundEffects: true, podiumSounds: true, effectsVolume: true,
  background: true, backgroundVolume: true, channelName: true, channelLogo: true, subscribeAnimation: true, subscribeDuration: true,
}).extend({
  eventCallouts: z.boolean().default(true),
  dynamicPacing: z.boolean().default(false),
  overtakeSounds: z.boolean().default(true),
  openingHook: z.boolean().default(false),
  endingSummary: z.boolean().default(false),
  theme: z.enum(["editorial","midnight","broadcast","minimal","3d"]).default("editorial"),
  narration: z.boolean().default(false),
  narrationVoice: z.enum(NARRATION_VOICES.map(([id]) => id)).default(DEFAULT_NARRATION_VOICE),
  narrationFrequency: z.enum(["highlights","regular","frequent"]).default("regular"),
  enhancedChart: z.boolean().default(true),
  smoothOvertakes: z.boolean().default(true),
  movementIndicators: z.boolean().default(true),
  source: z.string().trim().max(48).default(""),
  topN: z.number().int().min(2).max(15).default(10),
  duration: z.number().min(5).max(150).default(30),
  years: z.array(z.number().int().min(0).max(9999)).min(2).max(250),
  items: z.array(raceEntry).min(2).max(40),
});
const contender = entry.pick({ name: true, image: true });
const roundValue = z.number().nonnegative().max(Number.MAX_SAFE_INTEGER);
const battleBase = statsSchema.pick({
  title: true, source: true, soundEffects: true, podiumSounds: true, effectsVolume: true,
  background: true, backgroundVolume: true, channelName: true, channelLogo: true,
  subscribeAnimation: true, subscribeDuration: true,
}).extend({
  items: z.array(contender).length(2),
  rounds: z.array(z.object({
    label: z.string().trim().min(1).max(36),
    unit: z.string().trim().max(18).default(""),
    left: roundValue, right: roundValue,
    lowerWins: z.boolean().default(false),
  })).min(1).max(30),
  multipleRounds: z.boolean().default(true),
  vsIntro: z.boolean().default(true),
  showImages: z.boolean().default(true),
  showBars: z.boolean().default(true),
  animatedBars: z.boolean().default(true),
  liveScore: z.boolean().default(true),
  roundSuspense: z.boolean().default(true),
  roundWinners: z.boolean().default(true),
  finalResult: z.boolean().default(true),
  celebration: z.boolean().default(true),
  branding: z.boolean().default(true),
  autoSeo: z.boolean().default(true),
  secondsPerRound: z.number().min(2).max(10).default(4),
  narration: raceBase.shape.narration,
  narrationVoice: raceBase.shape.narrationVoice,
});
export type Battle = z.infer<typeof battleBase>;
function distinctNames(data: Battle) {
  return data.items[0]?.name.toLowerCase() !== data.items[1]?.name.toLowerCase();
}
export const battleSchema = battleBase.refine(distinctNames, "Use two different names.");
const battlePreset = battleBase.omit({ title: true, source: true, items: true, rounds: true });

const quizItem = contender.extend({ value: roundValue });
const quizBase = battleBase.pick({
  title: true, source: true, showImages: true, branding: true, channelLogo: true, channelName: true,
  subscribeAnimation: true, subscribeDuration: true, background: true, backgroundVolume: true,
  soundEffects: true, podiumSounds: true, effectsVolume: true, autoSeo: true, narrationVoice: true,
}).extend({
  quiz: z.literal("higher-lower"),
  unit: statsSchema.shape.unit,
  items: z.array(quizItem).min(2).max(20),
  quizIntro: z.boolean().default(true),
  increasingDifficulty: z.boolean().default(true),
  difficultyLabels: z.boolean().default(true),
  showProgress: z.boolean().default(true),
  countdown: z.boolean().default(true),
  animateAnswer: z.boolean().default(true),
  scorePrompt: z.boolean().default(true),
  guessSeconds: z.number().int().min(2).max(8).default(3),
  answerSeconds: z.number().min(1.5).max(5).default(2),
  narration: z.boolean().default(false),
  spokenAnswers: z.boolean().default(true),
});
export type Quiz = z.infer<typeof quizBase>;
function validateQuiz(data: Quiz, ctx: z.RefinementCtx) {
  if (data.items.length % 2) ctx.addIssue({code:"custom",message:"Each round needs two items."});
  for (let i = 0; i + 1 < data.items.length; i += 2) {
    const a = data.items[i], b = data.items[i+1];
    if (a.value === b.value || a.name.toLowerCase() === b.name.toLowerCase()) {
      ctx.addIssue({code:"custom", message:"Round " + (i / 2 + 1) + " needs two different names and values."});
    }
  }
}
export const quizSchema = quizBase.superRefine(validateQuiz);

const scaleBase=quizBase.pick({
 title:true,source:true,branding:true,channelName:true,channelLogo:true,subscribeAnimation:true,subscribeDuration:true,
 background:true,backgroundVolume:true,soundEffects:true,podiumSounds:true,effectsVolume:true,autoSeo:true,narrationVoice:true,showProgress:true
}).extend({
 trueScale:z.literal(true),hook:z.string().trim().max(90).default(""),closing:z.string().trim().max(100).default(""),
 items:z.array(z.object({name:contender.shape.name,model:z.enum(models),size:z.number().min(.000001).max(1e15),
 measure:z.enum(["mm","cm","m","km","ft","mi"]),speech:z.string().trim().max(100).default(""),image:z.undefined().optional()})).min(2).max(24),
 narration:z.boolean().default(true),opening:z.boolean().default(true),finalComparison:z.boolean().default(true),
 rotation:z.boolean().default(true),showGrid:z.boolean().default(true),showStars:z.boolean().default(true),
 showRuler:z.boolean().default(true),showRatio:z.boolean().default(true),showSize:z.boolean().default(true),
 travelSeconds:z.number().min(1).max(6).default(2.5),holdSeconds:z.number().min(1).max(7).default(2),
});
export type TrueScale=z.infer<typeof scaleBase>;
export const scaleSchema=scaleBase.superRefine((data,ctx)=>{
 const names=new Set<string>();
 for(const [i,item] of data.items.entries()){
 if(names.has(item.name.toLowerCase()))ctx.addIssue({code:"custom",path:["items",i],message:"Use a unique object name."});
 names.add(item.name.toLowerCase());
 if(i&&meters(data.items[i-1])>meters(item))ctx.addIssue({code:"custom",path:["items",i],message:"Sort objects from smallest to largest after converting units."});
 }
});
const scalePreset=scaleBase.omit({trueScale:true,hook:true,closing:true,items:true,title:true,source:true});

const eliminationItem = contender.extend({
  scores:z.array(z.number().min(-1e12).max(1e12)).min(1).max(12)
});
const eliminationBase = quizBase.pick({
  title:true,source:true,showImages:true,branding:true,channelLogo:true,channelName:true,
  subscribeAnimation:true,subscribeDuration:true,background:true,backgroundVolume:true,
  soundEffects:true,podiumSounds:true,effectsVolume:true,autoSeo:true,narrationVoice:true,
  countdown:true,showProgress:true,
}).extend({
  elimination:z.literal(true),
  hook:z.string().trim().max(90).default(""),
  items:z.array(eliminationItem).min(2).max(50),
  rules:z.array(z.object({
    label:z.string().trim().min(1).max(32),unit:z.string().trim().max(14).default(""),
    operator:z.enum(["gte","lte"]),threshold:z.number().min(-1e12).max(1e12),
    speech:z.string().trim().max(100).default("")
  })).min(1).max(12),
  opening:z.boolean().default(true),animateEliminations:z.boolean().default(true),
  showRemaining:z.boolean().default(true),showScores:z.boolean().default(true),
  winnerReveal:z.boolean().default(true),celebration:z.boolean().default(true),
  suspenseSounds:z.boolean().default(true),eliminationSounds:z.boolean().default(true),
  narration:z.boolean().default(true),spokenResults:z.boolean().default(true),
  roundSeconds:z.number().int().min(2).max(10).default(4),
  resultSeconds:z.number().min(1.5).max(5).default(2),
  winnerSeconds:z.number().min(2).max(7).default(3)
});
export type Elimination=z.infer<typeof eliminationBase>;
function validateElimination(data:Elimination,ctx:z.RefinementCtx){
  const names=new Set<string>();
  for(const [i,item] of data.items.entries()){
    const name=item.name.toLowerCase();
    if(names.has(name)) return ctx.addIssue({code:"custom",message:"Give each contender a unique name."});
    names.add(name);
    if(item.scores.length!==data.rules.length) return ctx.addIssue({code:"custom",path:["items",i],message:"Enter one score per round."});
  }
  for(const [i,{before,after}] of survivors(data).entries()){
    const message=!after.length?"Everyone is out. Loosen the threshold.":after.length===before.length?"Nobody is eliminated. Change or remove this rule.":
        i===data.rules.length-1 && after.length!==1?"Add another rule or change the threshold to leave one winner.":"";
    if(message)return ctx.addIssue({code:"custom",message:"Round "+(i+1)+" — "+message});
  }
}
export const eliminationSchema=eliminationBase.superRefine(validateElimination);
const eliminationPreset=eliminationBase.omit({elimination:true,title:true,hook:true,source:true,items:true,rules:true});

const country = z.string().refine(name=>countryNames.includes(name),"Choose a country from the map.");
const citation=z.string().url().max(300).regex(/^https:\/\//).optional();
const mapBase = quizBase.pick({
  title:true,source:true,branding:true,channelLogo:true,channelName:true,subscribeAnimation:true,
  subscribeDuration:true,background:true,backgroundVolume:true,soundEffects:true,podiumSounds:true,
  effectsVolume:true,autoSeo:true,narrationVoice:true,
}).extend({
  map:z.literal("conflict"),actor:country,hook:z.string().trim().max(90).default(""),reference:citation,
  items:z.array(z.object({
    year:z.number().int().min(1).max(9999),name:country,action:z.enum(mapActions),
    caption:z.string().trim().min(1).max(115),citation,image:z.undefined().optional(),
  })).min(1).max(20),
  narration:z.boolean().default(true),mapIntro:z.boolean().default(true),mapSummary:z.boolean().default(true),
  showRoute:z.boolean().default(true),showGrid:z.boolean().default(true),showTimeline:z.boolean().default(true),
  showHistory:z.boolean().default(true),showImpact:z.boolean().default(true),showBomb:z.boolean().default(true),
  showCaption:z.boolean().default(true),showSource:z.boolean().default(true),autoZoom:z.boolean().default(true),
  eventSeconds:z.number().min(3).max(15).default(6),zoom:z.number().min(1).max(3).default(1.65),
});
export type ConflictMap=z.infer<typeof mapBase>;
export const mapSchema=mapBase.superRefine((data,ctx)=>{
  data.items.forEach((event,i)=>{
    if(event.name===data.actor)ctx.addIssue({code:"custom",path:["items",i],message:"Choose a different country from the acting country."});
    if(i && data.items[i-1].year>event.year)ctx.addIssue({code:"custom",path:["items",i],message:"Keep events in chronological order."});
  });
});
const mapPreset=mapBase.omit({hook:true,title:true,actor:true,source:true,reference:true,map:true,items:true});

// A preset only owns presentation. The open dataset and publishing choices stay local.
const content = { title: true, unit: true, source: true, items: true } as const;
const quizPreset = quizBase.omit({ ...content, quiz: true });
const towerPreset = statsSchema.omit(content);
const racePreset = raceBase.omit({ ...content, years: true });
export type StudioKind = "scale" | "elimination" | "map" | "quiz" | "tower" | "race" | "battle";
export function statsPresetSchema(kind: StudioKind) {
  if (kind === "scale") return scalePreset;
  if (kind === "elimination") return eliminationPreset;
  if (kind === "map") return mapPreset;
  if (kind === "quiz") return quizPreset;
  if (kind === "battle") return battlePreset;
  return kind === "race" ? racePreset : towerPreset;
}
export type StatsStyle = z.infer<typeof scalePreset> | z.infer<typeof eliminationPreset> | z.infer<typeof mapPreset> | z.infer<typeof quizPreset> | z.infer<typeof towerPreset> | z.infer<typeof racePreset> | z.infer<typeof battlePreset>;

export type Race = z.infer<typeof raceBase>;
export type StudioData = TrueScale | Elimination | ConflictMap | Stats | Race | Battle | Quiz;
function validateRace(data: Race, ctx: z.RefinementCtx) {
  if (data.years.some((year, i) => i > 0 && year <= data.years[i - 1])) {
    ctx.addIssue({ code: "custom", path: ["years"], message: "Enter unique years in increasing order." });
  }
  const seen = new Set<string>();
  data.items.forEach((item, i) => {
    if (item.values.length !== data.years.length) ctx.addIssue({ code: "custom", path: ["items", i, "values"], message: "Include one value for each year." });
    if (seen.has(item.name.toLowerCase())) ctx.addIssue({ code: "custom", path: ["items", i, "name"], message: "Use a different name for each row." });
    seen.add(item.name.toLowerCase());
  });
}
export const raceSchema = raceBase.superRefine(validateRace);
const embeddedImage = z.string().max(120000).regex(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/).optional();
export const renderEliminationSchema = eliminationBase.extend({items:z.array(eliminationItem.extend({image:embeddedImage})).min(2).max(50)}).superRefine(validateElimination);
export const renderQuizSchema = quizBase.extend({
  items: z.array(quizItem.extend({ image: embeddedImage })).min(2).max(20),
}).superRefine(validateQuiz);
export const renderBattleSchema = battleBase.extend({
  items: z.array(contender.extend({ image: embeddedImage })).length(2),
}).refine(distinctNames, "Use two different names.");
export const renderRaceSchema = raceBase.extend({
  items: z.array(raceEntry.extend({ image: embeddedImage })).min(2).max(40),
}).superRefine(validateRace);

export const renderStatsSchema = statsSchema.extend({
  items: z.array(entry.extend({
    image: embeddedImage,
  })).min(2).max(25),
});
export type Stats = z.infer<typeof statsSchema>;
export const sampleStats = statsSchema.parse({
  title: "Most subscribed creators",
  unit: "Subscribers",
  secondsPerItem: 2,
  soundEffects: true,
  items: [
    { name: "Loop Lab", value: 8500000, image: "/stats/loop.jpg" },
    { name: "Nova Plays", value: 19000000, image: "/stats/nova.jpg" },
    { name: "Pixel Rush", value: 35000000, image: "/stats/pixel.jpg" },
    { name: "Orbit", value: 63000000, image: "/stats/orbit.jpg" },
    { name: "Sky Studio", value: 87000000, image: "/stats/sky.jpg" },
  ],
});
export const statsFps = 30;
export const titleHoldFrames = Math.round(statsFps * 0.9);
export const introFrames = titleHoldFrames + Math.round(statsFps * 0.7);

export const pullbackFrames = statsFps;
export const rankingHoldFrames = 2 * statsFps;
export const rankingFadeFrames = 9;

export const hookFrames = 75;

function factFor(data: Stats, items: Stats["items"], i: number) {
  const item = items[i];
  if (item.fact) return item.fact;
  if (!data.autoFacts) return "";
  const lowest = items[0];
  if (item.value === lowest.value) {
    const count = items.filter(other => other.value === lowest.value).length;
    if (count === items.length) return "Every entry has the same value.";
    return count > 1 ? count + " entries share the lowest value." : "The countdown starts with the smallest of " + items.length + " entries.";
  }
  // Only name entries already revealed, even during a suspense countdown.
  const ratio = item.value / lowest.value;
  if (ratio >= 2 && Number.isFinite(ratio)) {
    return "About " + compact.format(ratio) + " times the value of " + lowest.name + ".";
  }
  return comparisonLabel(item.value, lowest.value).slice(1) + " above " + lowest.name + ", the first entry.";
}

function rankingFacts(data: Stats, items: Stats["items"]) {
  if (!data.showFacts) return [];
  const facts = items.map((_, i) => factFor(data, items, i));
  if (data.factFrequency === "random") {
    // One eligible entry per group of four. The same seed drives preview and export.
    let seed = data.factSeed;
    for (let i = 0; i < facts.length; i += 4) {
      const candidates = facts.slice(i, i + 4).flatMap((text, j) => text ? [i + j] : []);
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const selected = candidates[Math.floor(seed / 2 ** 32 * candidates.length)];
      for (const index of candidates) if (index !== selected) facts[index] = "";
    }
    return facts;
  }
  const stride = data.factFrequency === "third" ? 3 : data.factFrequency === "fifth" ? 5 : 1;
  return facts.map((fact, i) => (i + 1) % stride === 0 ? fact : "");
}

export function statsTimeline(data: Stats) {
  const items = [...data.items].sort((a, b) => a.value - b.value);
  const facts = rankingFacts(data, items);
  let cursor = introFrames + (data.curiosityHook ? hookFrames : 0);
  return items.map((item, index) => {
    const rank = items.length - index;
    const pace = rank > 10 ? 0.6 : rank > 5 ? 0.8 : rank > 3 ? 1 : rank === 3 ? 1.25 : rank === 2 ? 1.5 : 2;
    const duration = statsFps * data.secondsPerItem * (data.dynamicPacing ? pace : 1);
    const start = Math.round(cursor);
    const suspense = data.winnerSuspense && rank === 1 && item.value > items[index - 1].value;
    const delay = suspense ? statsFps : 0;
    const end = Math.round(cursor + data.growthFraction * duration) + delay;
    cursor += duration + delay;
    const fact = facts[index] || "";
    if (fact) {
      const reading = data.factSeconds || Math.max(2, fact.length / 16, fact.split(/\s+/).length / 3);
      cursor = Math.max(cursor, end + Math.ceil(reading * statsFps) + 12);
    }
    return { item, start, end, duration, suspense, fact, next: Math.round(cursor) };
  });
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });
export function comparisonLabel(value: number, previous: number) {
  if (value === previous) return "Tied";
  const ratio = value / previous;
  if (ratio >= 2 && Number.isFinite(ratio)) return compact.format(ratio) + "×";
  const delta = value - previous;
  return "+" + (delta < 0.01 ? delta.toPrecision(2) : compact.format(delta));
}

// Use a round threshold only when exactly two entries exceed it.
// The metric may be non-additive (e.g. speed), so never assume sums make sense.
export function rankingQuestion(items: Stats["items"]) {
  const values = items.map(item => item.value).sort((a, b) => b - a);
  if (values[0] === values[1]) return "Who shares first place?";
  if (values.length > 2) {
    const power = Math.floor(Math.log10(values[1]));
    for (const factor of [5, 2, 1, 0.5]) {
      const cutoff = factor * 10 ** power;
      if (cutoff >= 1 && values[1] > cutoff && values[2] <= cutoff) {
        return "Which two pass " + compact.format(cutoff) + "?";
      }
    }
  }
  return "Who takes first place?";
}

export function pullbackStart(data: Stats) {
  return statsTimeline(data).at(-1)!.next + Math.round(data.winnerHold * statsFps);
}

export function outroStart(data: StudioData) {
  const fade = data.subscribeAnimation === "none" ? 0 : rankingFadeFrames;
  if ("trueScale" in data) return scalePlan(data).end + fade;
  if ("elimination" in data) return eliminationPlan(data).end + fade;
  if ("map" in data) return mapPlan(data).end + fade;
  if ("quiz" in data) return quizPlan(data).end + fade;
  if ("rounds" in data) return battlePlan(data).end + fade;
  if ("years" in data) return raceEnd(data) + raceHold(data) + (data.endingSummary ? summaryDuration : 0) + fade;
  return pullbackStart(data) + pullbackFrames + rankingHoldFrames + fade;
}

export function statsFrames(data: StudioData) {
  return outroStart(data) + (data.subscribeAnimation === "none" ? 0 : Math.round(data.subscribeDuration * statsFps));
}

export function backgroundGain(data: StudioData, frame: number) {
  return data.backgroundVolume * ("narration" in data && data.narration ? .45 : 1) * Math.min(1, frame / 9, (statsFrames(data) - frame) / statsFps);
}

export const buttonPresses = [0.46, 0.76] as const;

function towerSounds(data: Stats) {
  const timeline = statsTimeline(data);
  const sounds = timeline.flatMap(({ start, end, suspense }, index) => {
    const cues = [];
    const reward = data.podiumSounds && index === timeline.length - 1;
    if (suspense && data.podiumSounds) {
      cues.push({ frame: end - statsFps, file: "build.wav", duration: statsFps });
    }
    // Work backward so the last tick or winner reveal lands on the final value.
    if (reward) cues.push({ frame: end, file: "reveal.wav", duration: statsFps });
    if (data.soundEffects) {
      for (let frame = end; frame > start; ) {
        if (!(suspense && data.podiumSounds && frame >= end - statsFps) && (!reward || frame !== end)) cues.push({ frame, file: "tick.wav", duration: 2 });
        const remaining = (end - frame) / (end - start);
        frame -= Math.round(3 + 7 * remaining);
      }
    }
    return cues.sort((a, b) => a.frame - b.frame);
  });
  sounds.unshift({ frame: titleHoldFrames + (data.curiosityHook ? hookFrames : 0), file: "title-swish.wav", duration: introFrames - titleHoldFrames });
  return sounds;
}

function raceSounds(data: Race) {
  const sounds = [{ frame: 0, file: "title-swish.wav", duration: 21 }];
  const end = raceEnd(data);
  const { changes, ticks } = racePlan(data);
  const passes = data.overtakeSounds ? changes.filter(f => f < end - 9) : [];
  for (const frame of passes) sounds.push({ frame, file: "pass.wav", duration: 8 });
  if (data.soundEffects) for (const frame of ticks) {
    if (!passes.some(pass => Math.abs(pass - frame) < 6)) sounds.push({ frame, file: "tick.wav", duration: 2 });
  }
  if (data.podiumSounds) sounds.push({ frame: end, file: "reveal.wav", duration: statsFps });
  return sounds;
}

export function statsSounds(data: StudioData) {
  const sounds = "trueScale" in data ? scaleSounds(data) : "elimination" in data ? eliminationSounds(data) : "map" in data ? mapSounds(data) : "quiz" in data ? quizSounds(data) : "rounds" in data ? battleSounds(data) : "years" in data ? raceSounds(data) : towerSounds(data);
  if (data.subscribeAnimation === "buttons" && (!("branding" in data) || data.soundEffects)) {
    const start = outroStart(data);
    const length = statsFrames(data) - start;
    for (const at of buttonPresses) {
      sounds.push({ frame: start + Math.ceil(length * at), file: "click.wav", duration: 3 });
    }
  }
  return sounds;
}
