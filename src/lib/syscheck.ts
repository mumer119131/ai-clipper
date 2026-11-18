import "server-only";
import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);

export type SystemCheck = { name: string; ok: boolean; detail: string };

async function checkBinary(name: string, args: string[], parse?: (out: string) => string): Promise<SystemCheck> {
  try {
    const { stdout } = await exec(name, args, { timeout: 10_000 });
    const firstLine = stdout.trim().split("\n")[0];
    return { name, ok: true, detail: parse ? parse(firstLine) : firstLine };
  } catch {
    return { name, ok: false, detail: "Not found — install with Homebrew" };
  }
}

export async function runSystemChecks(): Promise<SystemCheck[]> {
  return Promise.all([
    checkBinary("yt-dlp", ["--version"], (v) => `v${v}`),
    checkBinary("ffmpeg", ["-version"], (v) => v.replace("ffmpeg version ", "v").split(" ")[0]),
    checkBinary("ffprobe", ["-version"], (v) => v.replace("ffprobe version ", "v").split(" ")[0]),
  ]);
}
