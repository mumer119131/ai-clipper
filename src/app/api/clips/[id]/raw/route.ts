import { db } from "@/lib/db";
import { isRenderedPath } from "@/lib/pipeline/download";
import { streamFileResponse } from "@/lib/stream-file";

export const dynamic = "force-dynamic";

/** The raw downloaded segment — the Remotion renderer reads its footage from here. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const clip = await db.clip.findUnique({ where: { id } });
  const rawPath = clip?.rawPath ?? (isRenderedPath(clip?.filePath) ? null : clip?.filePath);
  if (!clip || !rawPath) return new Response("Not found", { status: 404 });
  const res = await streamFileResponse(rawPath, req);
  res.headers.set("Cache-Control", "private, no-store");
  if (new URL(req.url).searchParams.has("download")) {
    const name = clip.title.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "clip";
    res.headers.set("Content-Disposition", `attachment; filename="${name}-source.mp4"`);
  }
  return res;
}
