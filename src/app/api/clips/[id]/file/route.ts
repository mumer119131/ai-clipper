import { db } from "@/lib/db";
import { streamFileResponse } from "@/lib/stream-file";

export const dynamic = "force-dynamic";

/** The clip's final deliverable (rendered clip, or raw cut until rendered). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const clip = await db.clip.findUnique({ where: { id } });
  if (!clip?.filePath) return new Response("Not found", { status: 404 });

  const res = await streamFileResponse(clip.filePath, req);
  // Re-rendering replaces the contents served by this URL.
  res.headers.set("Cache-Control", "private, no-store");
  if (new URL(req.url).searchParams.has("download")) {
    const safeName = clip.title.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "clip";
    res.headers.set("Content-Disposition", `attachment; filename="${safeName}.mp4"`);
  }
  return res;
}
