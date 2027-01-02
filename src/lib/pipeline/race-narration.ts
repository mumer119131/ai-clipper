import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { scalePlan } from "../true-scale";
import { eliminationPlan } from "../elimination";
import { mapCommentary } from "../conflict-map";
import { quizCommentary } from "../higher-lower";
import { battleCommentary } from "../battle";
import { raceCommentary } from "../race-plan";
import { outroStart, type TrueScale, type Elimination, type ConflictMap, type Quiz, type Battle, type Race } from "../stats";
import { synthesizeNarration } from "./narration";

type VoiceLine = { audio: Buffer; frames: number };
const cache = new Map<string, VoiceLine>();
let queue = Promise.resolve();

async function lineAudio(data: Race | Battle | Quiz | ConflictMap | Elimination | TrueScale, text: string, signal: AbortSignal) {
  const key = data.narrationVoice + "|" + text;
  const work = queue.then(async () => {
    signal.throwIfAborted();
    const hit = cache.get(key);
    if (hit) return hit;
    const dir = await mkdtemp(path.join(tmpdir(), "race-voice-"));
    try {
      const file = path.join(dir, "line.wav");
      const { frames } = await synthesizeNarration(text, file, data.narrationVoice);
      const line = { frames, audio: await readFile(file) };
      if (cache.size >= 60) cache.delete(cache.keys().next().value!);
      cache.set(key, line);
      return line;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  queue = work.then(() => {}, () => {});
  return work;
}

export async function raceNarration(data: Race | Battle | Quiz | ConflictMap | Elimination | TrueScale, signal: AbortSignal) {
  const lines: {frame: number; text: string; fallback?: string; until?: number}[] = "trueScale" in data ? scalePlan(data).lines : "elimination" in data ? eliminationPlan(data).lines : "map" in data ? mapCommentary(data) : "quiz" in data ? quizCommentary(data) : "rounds" in data ? battleCommentary(data) : raceCommentary(data);
  const output = [];
  for (const [i, line] of lines.entries()) {
    let text = line.text;
    let spoken = await lineAudio(data, text, signal);
    // Fit short overruns without cutting the last word or talking over the next cue.
    const available = (line.until ?? lines[i + 1]?.frame ?? outroStart(data)) - line.frame - 4;
    if (line.fallback && spoken.frames > available * 1.35) {
      text = line.fallback;
      spoken = await lineAudio(data, text, signal);
    }
    const rate = Math.max(1, spoken.frames / available);
    if (rate > 1.35 && "trueScale" in data) throw Error("Shorten narration or increase the object hold.");
    if (rate > 1.35 && "elimination" in data) throw Error("Shorten the narration or increase round time.");
    if (rate > 1.35 && "map" in data) throw Error("Shorten the narration or increase time per event.");
    if (rate > 1.35) continue;
    output.push({ frame: line.frame, text, audio: spoken.audio, duration: Math.ceil(spoken.frames / rate), rate });
  }
  if (lines.length && !output.length) throw Error("Narration needs a longer timeline or shorter entry names.");
  return output;
}
