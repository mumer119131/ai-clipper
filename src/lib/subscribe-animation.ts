export const SUBSCRIBE_ANIMATIONS = ["none", "pill", "buttons", "minimal"] as const;
export type SubscribeAnimation = typeof SUBSCRIBE_ANIMATIONS[number];
export const SUBSCRIBE_STYLES = [
  { id: "pill" as const, name: "Soft pill", description: "A smooth slide with one combined invitation." },
  { id: "buttons" as const, name: "Double tap", description: "Subscribe and follow buttons with a tap animation." },
  { id: "minimal" as const, name: "Minimal", description: "Clean lettering with an animated accent line." },
];
export function subscribeWindow(duration: number, seconds = 3) {
  const length = Math.min(Math.max(0, duration), Math.max(2, Math.min(6, Number.isFinite(seconds) ? seconds : 3)));
  return { start: Math.max(0, duration - length), duration: length };
}
export function subscribeMotion(progress: number) {
  const enter = Math.min(1, Math.max(0, progress / 0.12));
  const exit = Math.min(1, Math.max(0, (1 - progress) / 0.08));
  return { opacity: Math.min(enter, exit), lift: (1 - enter) ** 3 * 45, scale: 0.88 + 0.12 * Math.min(1, enter), tapped: progress >= 0.52 };
}

/** Keep the CTA away from a title placed at the bottom of the frame. */
export function subscribeTop(titlePosition?: string, hasTitle = false) {
  return hasTitle && titlePosition === "bottom" ? 980 : 1460;
}
