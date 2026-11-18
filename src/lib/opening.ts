export const OPENING_PREVIEW_SECONDS = 5;

export function coldOpenWindow(duration: number, selected: number | null) {
  const length = Math.min(1.5, duration / 2);
  const lastStart = Math.max(0, duration - length);
  return {
    start: Math.min(lastStart, Math.max(0, selected ?? duration * 0.6)),
    length,
    lastStart,
  };
}
