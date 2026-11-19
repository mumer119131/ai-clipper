// Node 24+: regenerate the bundled samples once, never on page load.
import { KokoroTTS } from "kokoro-js";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NARRATION_VOICES, VOICE_SAMPLE_TEXT } from "../src/lib/narration-voices.ts";

const out = fileURLToPath(new URL("../public/narration-voices/", import.meta.url));
await mkdir(out, { recursive: true });
const scratch = await mkdtemp(path.join(tmpdir(), "clipper-voice-samples-"));
try {
  const pending = [];
  for (const [voice] of NARRATION_VOICES) {
    if (!(await stat(path.join(out, `${voice}.mp3`)).then((s) => s.size > 0, () => false))) pending.push(voice);
  }
  if (pending.length) {
    console.log(`Preparing ${pending.length} voice samples…`);
    const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
    for (const voice of pending) {
      if (!Object.hasOwn(tts.voices, voice)) throw new Error(`Unsupported voice: ${voice}`);
      const audio = await tts.generate(VOICE_SAMPLE_TEXT, { voice });
      const wav = path.join(scratch, `${voice}.wav`);
      await audio.save(wav);
      const encoded = path.join(scratch, `${voice}.mp3`);
      execFileSync("ffmpeg", ["-v", "error", "-i", wav, "-c:a", "libmp3lame", "-b:a", "64k", "-y", encoded]);
      const { copyFile } = await import("node:fs/promises");
      await copyFile(encoded, path.join(out, `${voice}.mp3`));
      console.log(`Saved ${voice}`);
    }
  }
} finally { await rm(scratch, { recursive: true, force: true }); }
