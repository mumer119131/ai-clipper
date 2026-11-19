import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { metaConnection } from "@/lib/meta";
import { queueMetaReel } from "@/lib/meta-publishing";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const clip = await db.clip.findUnique({ where: { id }, select: { video: { select: { creatorChannelId: true } } } });
  if (!clip) return NextResponse.json({ error: "Clip not found." }, { status: 404 });
  const connection = await metaConnection(clip.video.creatorChannelId);
  return NextResponse.json({ account: connection.account });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!["facebook", "instagram"].includes(body?.platform) || typeof body?.caption !== "string" || !body.caption.trim() || body.caption.length > 2200 ||
    typeof body?.destinationId !== "string" || !/^\d+$/.test(body.destinationId) || body.consent !== true || typeof body.aiGenerated !== "boolean") {
    return NextResponse.json({ error: "Choose a destination, caption (up to 2,200 characters), and approve posting." }, { status: 400 });
  }
  const scheduledAt = body.scheduledAt === undefined ? new Date() : new Date(typeof body.scheduledAt === "string" ? body.scheduledAt : NaN);
  if (!Number.isFinite(scheduledAt.getTime()) || (body.scheduledAt !== undefined && scheduledAt.getTime() < Date.now() + 60_000)) {
    return NextResponse.json({ error: "Pick a time at least one minute from now." }, { status: 400 });
  }
  try {
    await queueMetaReel(id, { platform: body.platform, destinationId: body.destinationId, caption: body.caption.trim(), aiGenerated: body.aiGenerated, scheduledAt });
    return NextResponse.json({ queued: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not queue this Reel." }, { status: 409 });
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!["facebook", "instagram"].includes(body?.platform) || !["cancel", "check"].includes(body?.action)) return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  const where = { clipId: id, platform: body.platform as string };
  const result = body.action === "cancel"
    ? await db.metaReelPost.updateMany({ where: { ...where, OR: [{ status: "queued" }, { status: "attention", publishAttempted: false }] }, data: { status: "cancelled", error: null } })
    : await db.metaReelPost.updateMany({ where: { ...where, status: "attention", remoteId: { not: null }, uploadUrl: { not: null } },
      data: { status: "processing", nextAttempt: new Date(), phaseStartedAt: new Date(), error: null } });
  return result.count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "This post changed or cannot be cancelled or checked." }, { status: 409 });
}
