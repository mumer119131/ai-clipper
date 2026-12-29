import type { Race } from "./stats";

export const raceIntro = 30;
export const hookDuration = 90;
export const summaryDuration = 120;
export const raceStart = (data: Race) => raceIntro + (data.openingHook ? hookDuration : 0);
export const raceEnd = (data: Race) => raceStart(data) + Math.round(data.duration * 30);
export const raceHold = (data: Race) => data.narration ? 120 : 60;
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });

export function valuesAt(data: Race, progress: number) {
  const { years } = data;
  const year = years[0] + (years.at(-1)! - years[0]) * progress;
  const i = Math.min(years.length - 2, years.findLastIndex(y => y <= year));
  const fraction = (year - years[i]) / (years[i + 1] - years[i]);
  const rows = data.items.map(({ values }, index) => ({
    index, value: values[i] + (values[i + 1] - values[i]) * fraction,
  })).sort((a, b) => b.value - a.value || a.index - b.index);
  return { year, progress, rows };
}

type Event = { frame: number; label: string; text: string; speech: string; priority: number };
const cache = new WeakMap<Race, ReturnType<typeof plan>>();
export function racePlan(data: Race) {
  let result = cache.get(data);
  if (!result) { result = plan(data); cache.set(data, result); }
  return result;
}

function plan(data: Race) {
  const frames = raceEnd(data) - raceStart(data);
  const count = Math.min(data.topN, data.items.length);
  const initial = valuesAt(data, 0).rows;
  const final = valuesAt(data, 1).rows;
  const name = (index: number) => data.items[index].name;
  // Weight calendar segments by rank changes and close contests, then invert
  // the cumulative weights so the requested runtime stays fixed.
  const steps = Math.min(600, frames);
  const density = [0];
  let previous = initial;
  for (let i = 1; i <= steps; i++) {
    const rows = valuesAt(data, i / steps).rows;
    const close = rows[0].value > 0 && rows[1].value / rows[0].value > .94;
    const swap = rows.slice(0, count).some((r, j) => previous[j].index !== r.index);
    const lead = previous[0].index !== rows[0].index;
    density.push(1 + (close ? .85 : 0) + (swap ? steps * .018 : 0) + (lead ? steps * .055 : 0));
    previous = rows;
  }
  // Spread emphasis across adjacent years to ease into and out of each pass.
  const radius = Math.ceil(steps * .014);
  const weights = [0];
  for (let i = 1; i <= steps; i++) {
    let sum = 0, total = 0;
    for (let j = Math.max(1, i - radius); j <= Math.min(steps, i + radius); j++) {
      const factor = radius + 1 - Math.abs(i - j);
      sum += density[j] * factor;
      total += factor;
    }
    weights.push(weights[i - 1] + sum / total);
  }
  const progress = [0];
  let segment = 1;
  for (let f = 1; f < frames; f++) {
    const target = weights[steps] * f / frames;
    while (segment < steps && weights[segment] < target) segment++;
    const part = (target - weights[segment - 1]) / (weights[segment] - weights[segment - 1]);
    progress.push(data.dynamicPacing ? (segment - 1 + part) / steps : f / frames);
  }
  progress.push(1);
  const candidates: Event[] = [];
  const ticks: number[] = [];
  const changes: number[] = [];
  previous = initial;
  let lastYear = data.years[0];
  let close = false;
  let lastLeader = initial[0].value > initial[1].value ? initial[0].index : -1;
  for (let f = 1; f <= frames; f++) {
    const frame = raceStart(data) + f;
    const { year, rows } = valuesAt(data, progress[f]);
    if (Math.floor(year) !== lastYear) {
      if (frame - (ticks.at(-1) ?? 0) >= 8 && f < frames) ticks.push(frame);
      lastYear = Math.floor(year);
    }
    function add(priority: number, label: string, text: string, speech = text) {
      candidates.push({ frame, label, text, speech, priority });
    }
    const leader = name(rows[0].index);
    if (rows[0].index !== lastLeader && rows[0].value > rows[1].value) {
      lastLeader = rows[0].index;
      add(6, "New leader", leader + " takes the lead");
    }
    const gap = rows[0].value - rows[1].value;
    const tight = gap > 0 && gap < rows[0].value * .03;
    if (tight && !close) add(4, "Close race", "Only " + compact.format(gap) + " separates the top two", "The gap is under three percent.");
    close = tight;
    for (let j = 0; j < count; j++) {
      const { index, value } = rows[j];
      const before = previous.findIndex(row => row.index === index);
      if (before !== j && frame - (changes.at(-1) ?? 0) > 12) changes.push(frame);
      if (before >= count) add(3, "New entry", name(index) + " enters the top " + count);
      else if (before > j && j > 0) add(1, "Moving up", name(index) + " moves to #" + (j + 1), name(index) + " moves to number " + (j + 1));
      if (value >= 10) {
        const power = 10 ** Math.floor(Math.log10(value));
        const threshold = value >= 5 * power ? 5 * power : power;
        if (previous[before].value < threshold) {
          add(2, "Milestone", name(index) + " reaches " + compact.format(threshold), name(index) + " reaches " + threshold.toLocaleString("en-US"));
        }
      }
    }
    previous = rows;
  }
  const events: Event[] = [];
  for (const candidate of candidates.sort((a,b) => b.priority - a.priority || a.frame - b.frame)) {
    if (candidate.frame < raceStart(data) + 15 && candidate.priority < 6) continue;
    if (!events.some(other => Math.abs(candidate.frame - other.frame) < 87)) events.push(candidate);
  }
  events.sort((a,b) => a.frame - b.frame);
  const winners = final.filter(row => row.value === final[0].value);
  const summary = [{ label: winners.length > 1 ? "Joint leaders" : "Final leader",
    name: winners.length === 1 ? name(final[0].index) : winners.length + " tied", value: compact.format(final[0].value) }];
  const gains = final.map(({index, value}, rank) => {
    const start = initial.findIndex(row => row.index === index);
    const base = initial[start].value;
    return { name: name(index), places: start - rank, growth: base > 0 ? (value / base - 1) * 100 : 0 };
  });
  const fastest = gains.slice().sort((a,b) => b.growth - a.growth)[0];
  if (fastest.growth > 0 && Number.isFinite(fastest.growth)) summary.push({ label: "Largest % increase", name: fastest.name, value: "+" + compact.format(fastest.growth) + "%" });
  const climber = gains.slice().sort((a,b) => b.places - a.places)[0];
  if (climber.places > 0) summary.push({ label: "Most places gained", name: climber.name, value: "↑ " + climber.places });
  const hook = initial[0].value === initial[1].value ? "Who will finish first?" : "Can anyone overtake " + name(initial[0].index) + "?";
  return { progress, events, changes, ticks, summary, hook };
}

// Separate speech from the visual switch so commentary can play without text.
export function raceCommentary(data: Race) {
  if (!data.narration) return [];
  const { events, hook, summary } = racePlan(data);
  const spacing = { highlights: 330, regular: 195, frequent: 126 }[data.narrationFrequency];
  const lines: { frame: number; text: string }[] = [];
  if (data.openingHook) lines.push({ frame: 3, text: hook });
  if (data.endingSummary && summary[0].label === "Final leader") {
    lines.push({ frame: raceEnd(data) + raceHold(data) + 4, text: summary[0].name + " finishes in first place." });
  }
  for (const event of events.slice().sort((a, b) => b.priority - a.priority)) {
    if (lines.some(line => Math.abs(line.frame - event.frame) < spacing && (line.frame < raceEnd(data) || event.priority < 6))) continue;
    lines.push({ frame: event.frame, text: event.speech + (/[.!?]$/.test(event.speech) ? "" : ".") });
  }
  if (!lines.length) lines.push({ frame: raceStart(data), text: "The race starts in " + data.years[0] + "." });
  return lines.sort((a,b) => a.frame - b.frame);
}
