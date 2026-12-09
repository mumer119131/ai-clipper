import { stat } from "node:fs/promises";
import { db } from "@/lib/db";
import { isRenderedPath } from "@/lib/pipeline/download";
import { sourceFrame, sourceFrameFailure, youtubeSourceFrame } from "@/lib/pipeline/source-frame";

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
  try {
    if (raw && await stat(raw).then(file => file.isFile(), () => false)) {
      return await sourceFrame(raw, offset, req.signal);
    }
    const start = clip.start + Math.max(0, offset - 0.45);
    return await youtubeSourceFrame(clip.video.ytId, start, Math.min(clip.end, start + 2), req.signal);
  } catch (error) {
    return sourceFrameFailure(error, req.signal);
  }
}
