import { db } from "@/lib/db";
import { streamFileResponse } from "@/lib/stream-file";

export const dynamic = "force-dynamic";

/** The raw downloaded segment — the Remotion renderer reads its footage from here. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const clip = await db.clip.findUnique({ where: { id } });
  if (!clip?.rawPath) return new Response("Not found", { status: 404 });
  return streamFileResponse(clip.rawPath, req);
}
