import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
export async function sourceFrame(source: string, seek: number, signal?: AbortSignal) {
  const { stdout } = await exec("ffmpeg", [
    "-v", "error", "-ss", String(seek), "-i", source,
    "-map", "0:v:0", "-vf", "scale='max(2,trunc(iw*sar/2)*2)':ih,setsar=1,scale='min(960,iw)':-2",
    "-frames:v", "1", "-an", "-c:v", "mjpeg", "-q:v", "3", "-f", "image2pipe", "pipe:1",
  ], { signal, timeout: 12_000, maxBuffer: 3 * 1024 * 1024, encoding: "buffer", windowsHide: true });
  if (!stdout.length) throw new Error("No frame at sample time");
  return new Response(new Uint8Array(stdout), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" } });
}
