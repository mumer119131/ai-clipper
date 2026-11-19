// English voices supported by the installed kokoro-js engine.
export const NARRATION_VOICES = [
  ["af_heart", "Heart"], ["af_alloy", "Alloy"], ["af_aoede", "Aoede"], ["af_bella", "Bella"],
  ["af_jessica", "Jessica"], ["af_kore", "Kore"], ["af_nicole", "Nicole"], ["af_nova", "Nova"],
  ["af_river", "River"], ["af_sarah", "Sarah"], ["af_sky", "Sky"],
  ["am_adam", "Adam"], ["am_echo", "Echo"], ["am_eric", "Eric"], ["am_fenrir", "Fenrir"],
  ["am_liam", "Liam"], ["am_michael", "Michael"], ["am_onyx", "Onyx"], ["am_puck", "Puck"], ["am_santa", "Santa"],
  ["bf_alice", "Alice"], ["bf_emma", "Emma"], ["bf_isabella", "Isabella"], ["bf_lily", "Lily"],
  ["bm_daniel", "Daniel"], ["bm_fable", "Fable"], ["bm_george", "George"], ["bm_lewis", "Lewis"],
] as const;
export type NarrationVoice = (typeof NARRATION_VOICES)[number][0];
export const DEFAULT_NARRATION_VOICE: NarrationVoice = "af_heart";
export const VOICE_SAMPLE_TEXT = "Wait for this moment. What happens next changes everything.";

export function parseNarrationVoice(value: unknown): NarrationVoice {
  return NARRATION_VOICES.find(([id]) => id === value)?.[0] ?? DEFAULT_NARRATION_VOICE;
}
export const voiceGender = (id: NarrationVoice) => id[1] === "f" ? "Female" : "Male";
export const voiceAccent = (id: NarrationVoice) => id[0] === "a" ? "American" : "British";
