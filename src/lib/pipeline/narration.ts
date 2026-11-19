import type { KokoroTTS } from "kokoro-js";
import { FPS } from "../../../remotion/props";
import { DEFAULT_NARRATION_VOICE, parseNarrationVoice, type NarrationVoice } from "../narration-voices";

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
let engine: Promise<KokoroTTS> | undefined;

function loadEngine() {
  engine ??= import("kokoro-js")
    .then(({ KokoroTTS }) => KokoroTTS.from_pretrained(MODEL, { dtype: "q8", device: "cpu" }))
    .catch((cause) => {
      engine = undefined;
      throw new Error("Kokoro could not load. The first narration render needs access to Hugging Face.", { cause });
    });
  return engine;
}

export async function synthesizeNarration(line: string, audioPath: string, voice: NarrationVoice = DEFAULT_NARRATION_VOICE) {
  // Older clips can have a longer on-screen hook. Keep the spoken intro brief.
  const text = line.replace(/\s+/g, " ").trim().split(" ").slice(0, 24).join(" ");
  const kokoro = await loadEngine();
  try {
    const audio = await kokoro.generate(text, { voice: parseNarrationVoice(voice) });
    const frames = Math.ceil(audio.audio.length * FPS / audio.sampling_rate);
    if (!Number.isSafeInteger(frames) || frames < 1) throw new Error("Kokoro returned empty audio.");
    await audio.save(audioPath);
    return { text, frames };
  } catch (cause) {
    throw new Error("Kokoro could not generate narration for this clip.", { cause });
  }
}
