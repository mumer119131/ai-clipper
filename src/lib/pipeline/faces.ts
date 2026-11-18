import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import path from "path";

const exec = promisify(execFile);

export type CropTrack = {
  width: number;
  height: number;
  duration: number;
  hasFaces: boolean;
  track: { t: number; x: number }[];
};

// venv layout differs by OS: Scripts\python.exe on Windows, bin/python elsewhere
const VENV_PYTHON =
  process.platform === "win32"
    ? path.join(process.cwd(), ".venv", "Scripts", "python.exe")
    : path.join(process.cwd(), ".venv", "bin", "python");
const SCRIPT = path.join(process.cwd(), "scripts", "detect_faces.py");

/**
 * Run the face-detection helper on a downloaded clip to get a horizontal pan
 * track. Returns null if the Python env is missing or detection fails — the
 * caller falls back to fitting the full frame.
 */
export async function detectFaceTrack(clipPath: string, signal?: AbortSignal): Promise<CropTrack | null> {
  const python = existsSync(VENV_PYTHON) ? VENV_PYTHON : "python3";
  if (!existsSync(SCRIPT)) return null;

  try {
    const { stdout } = await exec(python, [SCRIPT, clipPath], {
      signal, timeout: 5 * 60_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    const result = JSON.parse(stdout) as CropTrack;
    if (!result.hasFaces || result.track.length < 2) return null;
    return result;
  } catch {
    return null;
  }
}
