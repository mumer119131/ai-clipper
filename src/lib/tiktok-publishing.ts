import "server-only";
import { db } from "@/lib/db";
import { isRenderedPath } from "@/lib/pipeline/download";
import { probeClipDuration } from "@/lib/pipeline/clip-media";
import { deletingProjects } from "@/lib/pipeline/project-activity";
import { getConnectedAccount, submitTiktokClip, TiktokUploadRejected } from "@/lib/tiktok";
import { requireQualityApproval } from "@/lib/quality-review";

export const TIKTOK_SUBMISSION_TIMEOUT_MS = 120_000;
type Post = { caption: string; privacy: string; creatorUsername: string; openId: string };

export function tiktokErrorMessage(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  if (/token|refresh|expired|scope/i.test(message)) {
    return "TikTok session expired or scope missing. Reconnect in Settings.";
  }
  return message.slice(0, 250);
}

export function tiktokRetryable(startedAt = new Date()) {
  return [
    { tiktokStatus: null, tiktokPublishId: null },
    { tiktokStatus: "failed" },
    { tiktokStatus: "submitting", tiktokPublishId: null,
      tiktokCheckedAt: { lte: new Date(startedAt.getTime() - TIKTOK_SUBMISSION_TIMEOUT_MS) } },
  ];
}

export async function getTiktokClip(id: string) {
  return db.clip.findUnique({ where: { id }, include: { video: { select: { creatorChannelId: true } } } });
}

export async function postTiktokClip(
  id: string, post: Post, options: { schedule?: { when: Date; payload: string }; onProgress?: (value: number) => void } = {},
) {
  const clip = await getTiktokClip(id);
  if (!clip?.filePath || clip.status !== "done" || !isRenderedPath(clip.filePath) || deletingProjects.has(clip.videoId)) {
    throw new Error("The finished export is unavailable.");
  }
  await requireQualityApproval(id);
  const account = await getConnectedAccount(clip.video.creatorChannelId);
  if (!account?.openId || account.openId !== post.openId) {
    throw new Error("The destination account changed. Reconnect the original TikTok account or approve a new post.");
  }
  const startedAt = new Date();
  const attempt = { id, tiktokStatus: "submitting", tiktokCheckedAt: startedAt };
  const schedule = options.schedule
    ? { tiktokStatus: "scheduled", tiktokScheduledAt: options.schedule.when, tiktokSchedule: options.schedule.payload, tiktokOpenId: post.openId }
    : { OR: tiktokRetryable(startedAt) };
  const { count } = await db.clip.updateMany({
    where: { id, status: "done", filePath: clip.filePath, ...schedule },
    data: {
      tiktokStatus: "submitting", tiktokCheckedAt: startedAt, tiktokPublishId: null, tiktokUrl: null,
      tiktokError: null, tiktokOpenId: account.openId, tiktokSchedule: null, tiktokScheduledAt: null,
    },
  });
  if (!count) throw new Error("This clip already has a TikTok post queued, processing, or published.");
  let submittedId: string | null = null;
  try {
    options.onProgress?.(0);
    const publishId = await submitTiktokClip({
      account,
      creatorUsername: post.creatorUsername,
      filePath: clip.filePath,
      duration: await probeClipDuration(clip.filePath),
      caption: post.caption,
      privacy: post.privacy,
      onSubmitted: async (publishId) => {
        const saved = await db.clip.updateMany({
          where: attempt,
          data: { tiktokPublishId: publishId, tiktokStatus: "submitted", tiktokCheckedAt: new Date() },
        });
        if (!saved.count) throw new Error("The TikTok upload attempt changed.");
        submittedId = publishId;
      },
      onProgress: options.onProgress,
    });
    await db.clip.updateMany({
      where: { id, tiktokPublishId: publishId, tiktokStatus: "submitted" },
      data: { tiktokStatus: "processing", tiktokCheckedAt: null },
    });
  } catch (err) {
    const rejected = err instanceof TiktokUploadRejected;
    const message = submittedId && !rejected
      ? "Upload interrupted after submission. Check the clip’s TikTok status before trying again."
      : tiktokErrorMessage(err);
    await db.clip.updateMany({
      where: submittedId ? { id, tiktokPublishId: submittedId, tiktokStatus: "submitted" } : attempt,
      data: { tiktokStatus: !submittedId || rejected ? "failed" : "submitted", tiktokError: message, tiktokCheckedAt: null },
    });
    throw new Error(message);
  }
}

export async function processDueTiktokPost() {
  const clip = await db.clip.findFirst({
    where: { tiktokStatus: "scheduled", tiktokScheduledAt: { lte: new Date() },
      qualityStatus: { in: ["passed", "approved"] } },
    orderBy: [{ tiktokScheduledAt: "asc" }, { id: "asc" }],
    select: { id: true, tiktokScheduledAt: true, tiktokSchedule: true, tiktokOpenId: true },
  });
  if (!clip) return false;

  try {
    const post = JSON.parse(clip.tiktokSchedule ?? "null") as Omit<Post, "openId"> | null;
    if (!post || !clip.tiktokSchedule || !clip.tiktokOpenId || !clip.tiktokScheduledAt) throw new Error("This post is missing its approval or destination.");
    await postTiktokClip(clip.id, { ...post, openId: clip.tiktokOpenId }, {
      schedule: { when: clip.tiktokScheduledAt, payload: clip.tiktokSchedule },
    });
  } catch (err) {
    // Only settle an unclaimed schedule. postTiktokClip handles failures after claim.
    await db.clip.updateMany({
      where: { id: clip.id, tiktokStatus: "scheduled", tiktokScheduledAt: clip.tiktokScheduledAt, tiktokSchedule: clip.tiktokSchedule },
      data: { tiktokStatus: "failed", tiktokSchedule: null, tiktokScheduledAt: null, tiktokError: tiktokErrorMessage(err) },
    });
  }
  return true;
}
