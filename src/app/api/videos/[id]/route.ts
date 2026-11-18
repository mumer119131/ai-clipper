import { NextResponse } from "next/server";
import { buildVideoPayload } from "@/lib/video-payload";
import { refreshTiktokPosts } from "@/lib/tiktok-status";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (new URL(req.url).searchParams.get("tiktok") === "refresh") {
    await refreshTiktokPosts(id);
  }
  const payload = await buildVideoPayload(id);
  if (!payload) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(payload);
}
