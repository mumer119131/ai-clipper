/**
 * Scheduling slots for YouTube uploads. Asia/Karachi (PKT, UTC+5, no DST),
 * three shorts a day. All math is done in UTC ms; PKT wall-clock is derived
 * with a fixed offset (safe because Pakistan doesn't observe DST).
 */

export const SCHEDULE_TIMEZONE = "Asia/Karachi";
const TZ_OFFSET_MIN = 5 * 60; // UTC+5
const OFFSET_MS = TZ_OFFSET_MIN * 60_000;
const MIN_LEAD_MS = 15 * 60_000; // don't allow scheduling sooner than 15 min out

/** Preferred daily posting slots, PKT wall-clock. */
export const DAILY_SLOTS = [
  { h: 13, m: 0 }, // 1:00 PM
  { h: 17, m: 0 }, // 5:00 PM
  { h: 20, m: 30 }, // 8:30 PM
] as const;

function pktDayParts(utcMs: number) {
  const d = new Date(utcMs + OFFSET_MS);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), day: d.getUTCDate() };
}

/** UTC ms for a PKT wall-clock slot on a given PKT calendar day. */
function slotUtcMs(y: number, mo: number, day: number, h: number, m: number): number {
  return Date.UTC(y, mo, day, h, m) - OFFSET_MS;
}

/** All slot times (UTC ms) over the next `days`, in chronological order. */
export function upcomingSlots(
  fromMs: number = Date.now(),
  days = 21,
  slots: ReadonlyArray<{ h: number; m: number }> = DAILY_SLOTS,
): number[] {
  const { y, mo, day } = pktDayParts(fromMs);
  const out: number[] = [];
  for (let d = 0; d < days; d++) {
    for (const s of slots) {
      const ms = slotUtcMs(y, mo, day + d, s.h, s.m);
      if (ms > fromMs + MIN_LEAD_MS) out.push(ms);
    }
  }
  return out.sort((a, b) => a - b);
}

/** The earliest preferred slot not already taken; falls back to last+4h. */
export function suggestNextSlot(takenMs: number[], nowMs: number = Date.now()): number {
  const taken = new Set(takenMs.map((t) => Math.round(t / 60_000))); // minute precision
  for (const ms of upcomingSlots(nowMs)) {
    if (!taken.has(Math.round(ms / 60_000))) return ms;
  }
  const base = takenMs.length ? Math.max(...takenMs) : nowMs;
  return base + 4 * 3_600_000;
}

/** "YYYY-MM-DDTHH:mm" in PKT — for an <input type="datetime-local"> value. */
export function toPktInputValue(utcMs: number): string {
  const d = new Date(utcMs + OFFSET_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** Interpret a datetime-local value as PKT wall-clock → UTC ISO string. */
export function pktInputToUtcIso(value: string): string {
  const [datePart, timePart] = value.split("T");
  const [y, mo, day] = datePart.split("-").map(Number);
  const [h, m] = (timePart ?? "0:0").split(":").map(Number);
  const ms = Date.UTC(y, mo - 1, day, h, m) - OFFSET_MS;
  return new Date(ms).toISOString();
}

/** Human label, e.g. "Mon, Jul 14 · 1:00 PM PKT". */
export function formatPkt(utcMs: number): string {
  const d = new Date(utcMs + OFFSET_MS);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  const mm = String(m).padStart(2, "0");
  return `${days[d.getUTCDay()]}, ${months[d.getUTCMonth()]} ${d.getUTCDate()} · ${h}:${mm} ${ampm} PKT`;
}
