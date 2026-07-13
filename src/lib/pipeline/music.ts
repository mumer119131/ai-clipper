import { execFile } from "child_process";
import { promisify } from "util";
import { readdir, rename, rm } from "fs/promises";
import path from "path";
import { STORAGE_DIR } from "./download";

const exec = promisify(execFile);

const MUSIC_DIR = path.join(STORAGE_DIR, "music");
const AUDIO_EXTS = new Set([".mp3", ".m4a", ".wav", ".aac", ".ogg"]);

/** Any audio file dropped into storage/music/ becomes a candidate bed track. */
export async function pickMusicTrack(): Promise<string | null> {
  try {
    const files = (await readdir(MUSIC_DIR)).filter((f) => AUDIO_EXTS.has(path.extname(f).toLowerCase()));
    if (files.length === 0) return null;
    return path.join(MUSIC_DIR, files[Math.floor(Math.random() * files.length)]);
  } catch {
    return null; // directory doesn't exist — music disabled
  }
}

/**
 * Mix a quiet music bed under the clip's voice track with sidechain ducking:
 * the music automatically dips whenever someone speaks. Video stream is
 * copied untouched. Replaces the input file in place.
 */
export async function mixMusicInPlace(videoPath: string, musicPath: string): Promise<void> {
  const tmpPath = videoPath.replace(/\.mp4$/, ".music.tmp.mp4");
  await exec(
    "ffmpeg",
    [
      "-y",
      "-i", videoPath,
      "-stream_loop", "-1",
      "-i", musicPath,
      "-filter_complex",
      "[1:a]volume=0.25[m];[m][0:a]sidechaincompress=threshold=0.03:ratio=12:attack=10:release=400[duck];[0:a][duck]amix=inputs=2:duration=first:normalize=0[aout]",
      "-map", "0:v",
      "-map", "[aout]",
      "-c:v", "copy",
      "-c:a", "aac",
      "-b:a", "192k",
      "-shortest",
      tmpPath,
    ],
    { timeout: 10 * 60_000, maxBuffer: 16 * 1024 * 1024 },
  );
  await rm(videoPath);
  await rename(tmpPath, videoPath);
}
