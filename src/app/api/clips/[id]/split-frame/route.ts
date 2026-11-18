import { execFile } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { db } from "@/lib/db";
import { downloadSegment, isRenderedPath } from "@/lib/pipeline/download";

const exec = promisify(execFile);

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const clip = await db.clip.findUnique({ where: { id }, select: {
    start: true, end: true, rawPath: true, filePath: true, video: { select: { ytId: true } },
  } });
  if (!clip) return Response.json({ error: "Clip not found." }, { status: 404 });
  const duration = clip.end - clip.start;
  if (!Number.isFinite(duration) || duration <= 0) {
    return Response.json({ error: "This clip has no source range to preview." }, { status: 422 });
  }
  const offset = duration * (0.12 + 0.75 * Math.random());
  const raw = clip.rawPath ?? (isRenderedPath(clip.filePath) ? null : clip.filePath);
  let scratch: string | undefined;
  try {
    let source = raw;
    let seek = offset;
    if (!source || !(await stat(source).then((file) => file.isFile(), () => false))) {
      if (!/^[\w-]{11}$/.test(clip.video.ytId)) throw new Error("Missing YouTube source");
      scratch = await mkdtemp(path.join(tmpdir(), "ai-clipper-frame-"));
      source = path.join(scratch, "sample.mp4");
      seek = Math.min(0.45, offset);
      const start = clip.start + offset - seek;
      await downloadSegment({
        url: `https://www.youtube.com/watch?v=${clip.video.ytId}`,
        start, end: Math.min(clip.end, start + 2), outPath: source,
        preview: true, maxAttempts: 1, signal: req.signal,
      });
    }
    const { stdout } = await exec("ffmpeg", [
      "-v", "error", "-ss", String(seek), "-i", source,
      "-map", "0:v:0", "-vf", "scale='max(2,trunc(iw*sar/2)*2)':ih,setsar=1,scale='min(960,iw)':-2",
      "-frames:v", "1", "-an", "-c:v", "mjpeg", "-q:v", "3", "-f", "image2pipe", "pipe:1",
    ], { signal: req.signal, timeout: 12_000, maxBuffer: 3 * 1024 * 1024, encoding: "buffer", windowsHide: true });
    if (stdout.length === 0) throw new Error("No frame at sample time");
    return new Response(new Uint8Array(stdout), { headers: {
      "Content-Type": "image/jpeg", "Cache-Control": "private, no-store",
    } });
  } catch {
    return Response.json({ error: "Could not load a source frame. Try another frame." }, { status: 502 });
  } finally {
    if (scratch) await rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}
