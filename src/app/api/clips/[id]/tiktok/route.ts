import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isRenderedPath } from "@/lib/pipeline/download";
import { probeClipDuration } from "@/lib/pipeline/clip-media";
import { deletingProjects } from "@/lib/pipeline/project-activity";
import { getConnectedAccount, getTiktokCreator, type TiktokPrivacy } from "@/lib/tiktok";
import { getTiktokClip, postTiktokClip, tiktokErrorMessage, tiktokRetryable } from "@/lib/tiktok-publishing";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const clip = await getTiktokClip(id);
    if (!clip) return NextResponse.json({ error: "Clip not found." }, { status: 404 });
    if (!clip.filePath || clip.status !== "done" || !isRenderedPath(clip.filePath)) {
      return NextResponse.json({ error: "The finished export is unavailable." }, { status: 409 });
    }
    const account = await getConnectedAccount(clip.video.creatorChannelId);
    if (!account?.openId) return NextResponse.json({ error: "Connect TikTok for this creator channel in Settings." }, { status: 409 });
    const [creator, duration] = await Promise.all([getTiktokCreator(account), probeClipDuration(clip.filePath)]);
    return NextResponse.json({ ...creator, openId: account.openId, duration });
  } catch (err) {
    return NextResponse.json({ error: tiktokErrorMessage(err) }, { status: 502 });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const caption = typeof body?.caption === "string" ? body.caption.trim() : "";
  const privacy = typeof body?.privacy === "string" ? body.privacy : "";
  const creatorUsername = typeof body?.creatorUsername === "string" ? body.creatorUsername : "";
  const openId = typeof body?.openId === "string" ? body.openId : "";
  if (!caption || caption.length > 2200 || !privacy || !creatorUsername || !openId || body.consent !== true) {
    return NextResponse.json({ error: "A caption, destination, visibility, and posting approval are required." }, { status: 400 });
  }

  if (body.scheduledAt !== undefined) {
    const time = typeof body.scheduledAt === "string" ? Date.parse(body.scheduledAt) : NaN;
    if (!Number.isFinite(time) || time < Date.now() + 60_000) {
      return NextResponse.json({ error: "Pick an upload time at least one minute from now." }, { status: 400 });
    }
    try {
      const clip = await getTiktokClip(id);
      if (!clip?.filePath || clip.status !== "done" || !isRenderedPath(clip.filePath) || deletingProjects.has(clip.videoId)) {
        return NextResponse.json({ error: "The finished export is unavailable." }, { status: 409 });
      }
      const account = await getConnectedAccount(clip.video.creatorChannelId);
      if (!account || account.openId !== openId) {
        return NextResponse.json({ error: "The TikTok destination changed. Reopen the posting dialog." }, { status: 409 });
      }
      const creator = await getTiktokCreator(account);
      if (creator.username !== creatorUsername || !creator.privacyOptions.includes(privacy as TiktokPrivacy)) {
        return NextResponse.json({ error: "Review this account’s current TikTok posting options and try again." }, { status: 409 });
      }
      if (await probeClipDuration(clip.filePath) > creator.maxDuration) {
        return NextResponse.json({ error: `This TikTok account accepts videos up to ${creator.maxDuration} seconds.` }, { status: 409 });
      }
      const { count } = await db.clip.updateMany({
        where: { id, status: "done", filePath: clip.filePath, OR: tiktokRetryable() },
        data: {
          tiktokStatus: "scheduled", tiktokScheduledAt: new Date(time), tiktokPublishId: null, tiktokUrl: null,
          tiktokSchedule: JSON.stringify({ caption, privacy, creatorUsername }), tiktokOpenId: openId, tiktokError: null,
        },
      });
      return count
        ? NextResponse.json({ scheduled: true })
        : NextResponse.json({ error: "The clip changed or already has a post queued." }, { status: 409 });
    } catch (err) {
      return NextResponse.json({ error: tiktokErrorMessage(err) }, { status: 502 });
    }
  }

  const encoder = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream({
    async start(controller) {
      const send = (message: unknown) => { if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify(message) + "\n")); };
      let previousPercent = -1;
      try {
        await postTiktokClip(id, { caption, privacy, creatorUsername, openId }, {
          onProgress: (value) => {
            const percent = Math.floor(value * 100);
            if (percent !== previousPercent) {
              previousPercent = percent;
              send({ type: "progress", value });
            }
          },
        });
        send({ type: "submitted" });
      } catch (err) {
        send({ type: "error", message: tiktokErrorMessage(err) });
      } finally {
        if (!cancelled) controller.close();
      }
    },
    cancel() { cancelled = true; },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { count } = await db.clip.updateMany({
    where: { id, tiktokStatus: "scheduled" },
    data: { tiktokStatus: null, tiktokSchedule: null, tiktokScheduledAt: null, tiktokOpenId: null, tiktokError: null },
  });
  return count
    ? NextResponse.json({ cancelled: true })
    : NextResponse.json({ error: "This schedule has already changed or started uploading." }, { status: 409 });
}
