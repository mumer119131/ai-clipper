import { execFile } from "child_process";
import { promisify } from "util";
import { readdir, rename, rm } from "fs/promises";
import path from "path";
import { STORAGE_DIR } from "./download";

const exec = promisify(execFile);

const MUSIC_DIR = path.join(STORAGE_DIR, "music");
const AUDIO_EXTS = new Set([".mp3", ".m4a", ".wav", ".aac", ".ogg"]);

/** Filenames of audio tracks available in storage/music/. */
export async function listMusicTracks(): Promise<string[]> {
  try {
    return (await readdir(MUSIC_DIR))
      .filter((f) => AUDIO_EXTS.has(path.extname(f).toLowerCase()))
      .sort();
  } catch {
    return []; // directory doesn't exist yet
  }
}

/** Any audio file dropped into storage/music/ becomes a candidate bed track. */
export async function pickMusicTrack(): Promise<string | null> {
  const files = await listMusicTracks();
  if (files.length === 0) return null;
  return path.join(MUSIC_DIR, files[Math.floor(Math.random() * files.length)]);
}

/**
 * Resolve a per-generation music choice to a file path.
 * "none" → no music, "random" → a random track, else a specific filename.
 * Filenames are basename-guarded and existence-checked to block traversal.
 */
export async function resolveMusicTrack(choice: string): Promise<string | null> {
  if (!choice || choice === "none") return null;
  if (choice === "random") return pickMusicTrack();

  const safe = path.basename(choice);
  const available = await listMusicTracks();
  if (!available.includes(safe)) return null; // deleted/renamed → silently no music
  return path.join(MUSIC_DIR, safe);
}

/**
 * Mix a quiet music bed under the clip's voice track with sidechain ducking:
 * the music automatically dips whenever someone speaks. Video stream is
 * copied untouched. Replaces the input file in place.
 */
export async function mixMusicInPlace(videoPath: string, musicPath: string, delaySeconds = 0): Promise<void> {
  const tmpPath = videoPath.replace(/\.mp4$/, ".music.tmp.mp4");
  const delay = delaySeconds > 0 ? `,adelay=${Math.round(delaySeconds * 1000)}:all=1` : "";
  await exec(
    "ffmpeg",
    [
      "-y",
      "-i", videoPath,
      "-stream_loop", "-1",
      "-i", musicPath,
      "-filter_complex",
      `[1:a]volume=0.25${delay}[m];[m][0:a]sidechaincompress=threshold=0.03:ratio=12:attack=10:release=400[duck];[0:a][duck]amix=inputs=2:duration=first:normalize=0[aout]`,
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
