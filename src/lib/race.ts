import { raceEnd, raceIntro, type Race } from "./stats";

export const raceColors = ["#2660dd", "#f37937", "#129983", "#9465cf", "#d74f73", "#08a5cc", "#dc9d1a", "#605bdd", "#407b66", "#d65837", "#598bc9", "#8b728a"];

const clamp = (n: number) => Math.max(0, Math.min(n, 1));

// Use actual calendar spacing even when the input misses years.
function snapshot(data: Race, frame: number) {
  const { years } = data;
  const progress = clamp((frame - raceIntro) / (raceEnd(data) - raceIntro));
  const year = years[0] + (years.at(-1)! - years[0]) * progress;
  const i = Math.min(years.length - 2, years.findLastIndex(y => y <= year));
  const fraction = (year - years[i]) / (years[i + 1] - years[i]);
  const rows = data.items.map(({ values }, index) => ({
    index, value: values[i] + (values[i + 1] - values[i]) * fraction,
  })).sort((a, b) => b.value - a.value || a.index - b.index);
  return { year, progress, rows };
}

export function raceAt(data: Race, frame: number) {
  const current = snapshot(data, frame);
  const count = Math.min(data.topN, data.items.length);
  // Smooth rank only. Values remain exact at each input year. Entries outside
  // the visible range wait one row below the chart until they cross the cutoff.
  const positions = data.items.map(() => 0);
  let total = 0;
  const radius = Math.max(0, Math.min(6, frame - raceIntro, raceEnd(data) - frame));
  for (let offset = -radius; offset <= radius; offset++) {
    const weight = radius + 1 - Math.abs(offset);
    const sample = snapshot(data, Math.max(raceIntro, Math.min(raceEnd(data), frame + offset)));
    sample.rows.forEach(({ index }, rank) => { positions[index] += weight * Math.min(count, rank); });
    total += weight;
  }
  return {
    year: current.year, progress: current.progress, count,
    maximum: current.rows[0].value || 1,
    rows: current.rows.map(row => ({ ...row, position: positions[row.index] / total }))
      .filter(row => row.position < count),
  };
}
