import type { Race } from "./stats";
import { raceEnd, raceStart, racePlan, valuesAt } from "./race-plan";

export const raceColors = ["#2660dd", "#f37937", "#129983", "#9465cf", "#d74f73", "#08a5cc", "#dc9d1a", "#605bdd", "#407b66", "#d65837", "#598bc9", "#8b728a"];

const clamp = (n: number) => Math.max(0, Math.min(n, 1));

// Use actual calendar spacing even when the input misses years.
function snapshot(data: Race, frame: number) {
  const f = Math.min(raceEnd(data), Math.max(raceStart(data), frame));
  return valuesAt(data, racePlan(data).progress[f - raceStart(data)]);
}

export function raceAt(data: Race, frame: number) {
  const current = snapshot(data, frame);
  const count = Math.min(data.topN, data.items.length);
  // Smooth rank only. Values remain exact at each input year. Entries outside
  // the visible range wait one row below the chart until they cross the cutoff.
  const positions = data.items.map(() => 0);
  let total = 0;
  const radius = Math.max(0, Math.min(data.smoothOvertakes ? 10 : 0, frame - raceStart(data), raceEnd(data) - frame));
  for (let offset = -radius; offset <= radius; offset++) {
    const weight = radius + 1 - Math.abs(offset);
    const sample = snapshot(data, Math.max(raceStart(data), Math.min(raceEnd(data), frame + offset)));
    sample.rows.forEach(({ index }, rank) => { positions[index] += weight * Math.min(count, rank); });
    total += weight;
  }
  const earlier = snapshot(data, frame - 21);
  const rows = current.rows.map((row, rank) => ({
    ...row, rank, position: positions[row.index] / total,
    gain: earlier.rows.findIndex(other => other.index === row.index) - rank,
  })).filter(row => row.position < count);
  // Split the available width into passing lanes instead of fading out the
  // displaced bar. Use entry identity for stable lanes across a rank change.
  const visible = rows.map(row => {
    let left = 0, right = 0;
    for (const other of rows) {
      if (row === other) continue;
      const distance = Math.abs(other.position - row.position);
      const t = clamp((1 - distance) / .52);
      const weight = t * t * (3 - 2 * t);
      if (other.index < row.index) left += weight;
      else right += weight;
    }
    const width = 1 / (1 + left + right);
    return { ...row, width, left: left * width };
  });
  return { year: current.year, progress: current.progress, count, maximum: current.rows[0].value || 1, rows: visible };
}
