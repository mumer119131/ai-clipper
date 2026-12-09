import { fetchYoutubeInfo, isYoutubeUrl } from "@/lib/ytdlp";
import { sourceFrameFailure, youtubeSourceFrame } from "@/lib/pipeline/source-frame";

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
  try {
    const info = await fetchYoutubeInfo(url, req.signal);
    if (info.is_live || !info.duration || !Number.isFinite(info.duration) || info.duration < 3 || !/^[\w-]{11}$/.test(info.id)) {
      return Response.json({ error: "Use a finished YouTube video with at least three seconds of footage." }, { status: 422 });
    }
    const start = Math.max(0, Math.min(info.duration - 2, info.duration * (0.12 + Math.random() * 0.7)));
    return await youtubeSourceFrame(info.id, start, start + 2, req.signal);
  } catch (error) {
    return sourceFrameFailure(error, req.signal);
  } finally {
    loading = false;
  }
}
