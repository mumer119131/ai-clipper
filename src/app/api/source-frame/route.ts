import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fetchYoutubeInfo, isYoutubeUrl } from "@/lib/ytdlp";
import { downloadSegment } from "@/lib/pipeline/download";
import { sourceFrame } from "@/lib/pipeline/source-frame";

export const dynamic = "force-dynamic";
let loading = false;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const url = typeof body?.url === "string" ? body.url.trim() : "";
  let valid = false;
  try { valid = isYoutubeUrl(url) && ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(new URL(url).hostname); } catch { /* Invalid URL. */ }
  if (!valid) return Response.json({ error: "Enter a YouTube video URL to load a reference frame." }, { status: 400 });
  if (loading) return Response.json({ error: "Another reference frame is loading. Try again shortly." }, { status: 429 });
  loading = true;
  let scratch: string | undefined;
  try {
    const info = await fetchYoutubeInfo(url);
    if (req.signal.aborted) throw new Error("Cancelled");
    if (info.is_live || !info.duration || info.duration < 3 || !/^[\w-]{11}$/.test(info.id)) {
      return Response.json({ error: "Use a finished YouTube video with at least three seconds of footage." }, { status: 422 });
    }
    scratch = await mkdtemp(path.join(tmpdir(), "ai-clipper-preset-frame-"));
    const file = path.join(scratch, "sample.mp4");
    const start = Math.max(0, Math.min(info.duration - 2, info.duration * (0.12 + Math.random() * 0.7)));
    await downloadSegment({ url: `https://www.youtube.com/watch?v=${info.id}`, start, end: start + 2,
      outPath: file, preview: true, maxAttempts: 1, signal: req.signal });
    return await sourceFrame(file, 0.25, req.signal);
  } catch {
    return Response.json({ error: "Could not load a reference frame. Try again or use a reference image." }, { status: 502 });
  } finally {
    loading = false;
    if (scratch) await rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}
