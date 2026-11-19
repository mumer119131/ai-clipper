import "server-only";
import { stat } from "node:fs/promises";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { MetaApiError, metaRequest, metaVersion, uploadMetaFile, validateMetaUploadUrl, type MetaPlatform } from "@/lib/meta";
import { isRenderedPath } from "@/lib/pipeline/download";
import { probeClipDuration } from "@/lib/pipeline/clip-media";
import { deletingProjects } from "@/lib/pipeline/project-activity";
import { requireQualityApproval } from "@/lib/quality-review";

export async function queueMetaReel(clipId: string, input: {
  platform: MetaPlatform; destinationId: string; caption: string; aiGenerated: boolean; scheduledAt: Date; slotCandidates?: Date[];
}) {
  const clip = await db.clip.findUnique({ where: { id: clipId }, include: { video: true } });
  if (!clip || clip.status !== "done" || !isRenderedPath(clip.filePath) || !clip.filePath || deletingProjects.has(clip.videoId)) {
    throw new Error("The finished export is unavailable.");
  }
  await requireQualityApproval(clipId);
  const [duration, file] = await Promise.all([probeClipDuration(clip.filePath), stat(clip.filePath)]);
  if (input.platform === "facebook" && (duration < 3 || duration > 90)) throw new Error("Facebook Reels must be 3–90 seconds including the opening. Export a shorter clip.");
  if (input.platform === "instagram" && (duration < 3 || duration > 900 || file.size > 300_000_000)) throw new Error("Instagram Reels must be 3–900 seconds and under 300 MB.");
  await db.$transaction(async (tx) => {
    const account = await tx.metaAccount.findUnique({ where: { id: clip.video.creatorChannelId } });
    const destinationId = input.platform === "facebook" ? account?.pageId : account?.instagramId;
    if (!account || !destinationId || destinationId !== input.destinationId) throw new Error("The Meta destination changed. Reopen the posting dialog.");
    const current = await tx.clip.findFirst({ where: { id: clipId, status: "done", filePath: clip.filePath, renderVersion: clip.renderVersion,
      qualityStatus: { in: ["passed", "approved"] } } });
    if (!current || deletingProjects.has(clip.videoId)) throw new Error("The export changed. Review it before posting.");
    const old = await tx.metaReelPost.findUnique({ where: { clipId_platform: { clipId, platform: input.platform } } });
    if (old && (old.publishAttempted || !["cancelled", "attention"].includes(old.status))) throw new Error("This clip already has a Reel queued or published. Check its current status.");
    let scheduledAt = input.scheduledAt;
    if (input.slotCandidates) {
      const occupied = await tx.metaReelPost.findMany({ where: { platform: input.platform, destinationId, status: { not: "cancelled" }, scheduledAt: { in: input.slotCandidates } }, select: { scheduledAt: true } });
      const taken = new Set(occupied.map(post => post.scheduledAt.getTime()));
      const free = input.slotCandidates.find(slot => slot.getTime() > Date.now() + 60_000 && !taken.has(slot.getTime()));
      if (!free) throw new Error("No free posting times remain in the next 90 days.");
      scheduledAt = free;
    }
    const data = { destinationId, destinationName: input.platform === "facebook" ? account.pageName : `@${account.instagramUsername || account.instagramId}`,
      caption: input.caption, aiGenerated: input.aiGenerated, scheduledAt, nextAttempt: scheduledAt,
      renderVersion: current.renderVersion, status: "queued", remoteId: null, uploadUrl: null, publishAttempted: false,
      publishedId: null, publishedUrl: null, progress: 0, error: null, phaseStartedAt: new Date() };
    await tx.metaReelPost.upsert({ where: { clipId_platform: { clipId, platform: input.platform } }, create: { clipId, platform: input.platform, ...data }, update: data });
  });
}

type FacebookStatus = { status: { video_status?: string; uploading_phase?: { status?: string; bytes_transfered?: number };
  processing_phase?: { status?: string }; publishing_phase?: { status?: string; publish_status?: string } } };

// A single durable row is kept per destination. Saving publishAttempted BEFORE
// the final POST prevents a restart or a lost response from making a second post.
export async function processDueMetaReel() {
  const post = await db.metaReelPost.findFirst({ where: { status: { in: ["queued", "initializing", "uploading", "processing", "publishing"] }, nextAttempt: { lte: new Date() },
    clip: { video: { publishingPaused: false } } }, orderBy: [{ nextAttempt: "asc" }, { id: "asc" }], include: { clip: { include: { video: true } } } });
  if (!post) return false;
  if (deletingProjects.has(post.clip.videoId)) return false;
  // Claim across processes; expired leases can be recovered after a restart.
  const lease = new Date(Date.now() + 35 * 60_000);
  const claimed = await db.metaReelPost.updateMany({ where: { id: post.id, status: post.status, nextAttempt: post.nextAttempt }, data: { nextAttempt: lease } });
  if (!claimed.count) return true;
  const save = (data: Parameters<typeof db.metaReelPost.update>[0]["data"]) => db.metaReelPost.update({ where: { id: post.id }, data });
  let publishingNow = false;
  try {
    const clip = post.clip;
    const account = await db.metaAccount.findUnique({ where: { id: clip.video.creatorChannelId } });
    const destination = post.platform === "facebook" ? account?.pageId : account?.instagramId;
    if (!account || destination !== post.destinationId) throw new Error("Reconnect the original Meta destination in Settings before continuing this post.");
    const token = decrypt(account.accessToken);
    if (post.status === "queued") {
      if (clip.status !== "done" || !clip.filePath || !isRenderedPath(clip.filePath) || clip.renderVersion !== post.renderVersion) throw new Error("The export changed. Review it and queue a new post.");
      if (!["passed", "approved"].includes(clip.qualityStatus)) {
        await save({ nextAttempt: new Date(Date.now() + 60_000) });
        return true;
      }
      await save({ status: "initializing", phaseStartedAt: new Date() });
      const created = post.platform === "facebook"
        ? await metaRequest<{ video_id: string; upload_url: string }>(`${destination}/video_reels`, token, { upload_phase: "start" }, "POST")
        : await metaRequest<{ id: string; uri?: string }>(`${destination}/media`, token, { media_type: "REELS", upload_type: "resumable", caption: post.caption,
          share_to_feed: "true", is_ai_generated: String(post.aiGenerated) }, "POST");
      const remoteId = "video_id" in created ? created.video_id : created.id;
      if (!/^\d+$/.test(remoteId)) throw new Error("Meta did not return a valid upload session.");
      const uploadUrl = validateMetaUploadUrl("upload_url" in created ? created.upload_url : created.uri || `https://rupload.facebook.com/ig-api-upload/${metaVersion()}/${remoteId}`);
      await save({ status: "uploading", remoteId, uploadUrl, progress: 0.1, phaseStartedAt: new Date() });
      await uploadMetaFile(uploadUrl, clip.filePath!, token);
      await save({ status: "processing", progress: 0.7, nextAttempt: new Date(Date.now() + 60_000), phaseStartedAt: new Date() });
      return true;
    }
    if (post.status === "initializing") throw new Error("The server stopped while creating an upload session. Retry to start a new upload.");
    if (!post.remoteId) throw new Error("The Meta upload session is missing. Retry from Exports.");
    if (post.status === "uploading") {
      if (post.platform === "instagram") throw new Error("The file upload was interrupted. Retry to create a fresh Instagram upload session.");
      const state = await metaRequest<FacebookStatus>(post.remoteId, token, { fields: "status" });
      if (state.status.uploading_phase?.status !== "completed" && state.status.uploading_phase?.status !== "complete") {
        if (!clip.filePath || !post.uploadUrl || clip.renderVersion !== post.renderVersion) throw new Error("The export changed during upload.");
        await uploadMetaFile(post.uploadUrl, clip.filePath, token, Number(state.status.uploading_phase?.bytes_transfered) || 0);
      }
      await save({ status: "processing", progress: 0.7, nextAttempt: new Date(Date.now() + 60_000), phaseStartedAt: new Date() });
      return true;
    }
    let ready = false;
    let published = false;
    if (post.platform === "instagram") {
      const state = await metaRequest<{ status_code: string }>(post.remoteId, token, { fields: "status_code" });
      published = state.status_code === "PUBLISHED";
      ready = state.status_code === "FINISHED";
      if (["ERROR", "EXPIRED"].includes(state.status_code)) throw new Error(`Instagram upload ${state.status_code.toLowerCase()}. Review this post in Exports.`);
    } else {
      const { status } = await metaRequest<FacebookStatus>(post.remoteId, token, { fields: "status" });
      published = status.publishing_phase?.publish_status === "published";
      // Facebook's finish call closes the upload session and can itself start
      // processing. Do not wait for encoding that requires finish to be sent.
      ready = ["completed", "complete"].includes(status.uploading_phase?.status ?? "") ||
        ["ready", "upload_complete"].includes(status.video_status ?? "") || status.processing_phase?.status === "completed";
      if ([status.video_status, status.processing_phase?.status, status.publishing_phase?.status].some((value) => ["error", "expired", "upload_failed"].includes(value ?? ""))) {
        throw new Error("Facebook could not process or publish this Reel. Check the Reel requirements and connection.");
      }
    }
    if (published) {
      await save({ status: "published", progress: 1, error: null,
        ...(post.platform === "facebook" ? { publishedId: post.remoteId, publishedUrl: `https://www.facebook.com/reel/${post.remoteId}` } : {}) });
      return true;
    }
    if (post.publishAttempted || post.status === "publishing" || !ready) {
      if (Date.now() - post.phaseStartedAt.getTime() > 5 * 60_000) throw new Error(post.publishAttempted
        ? "Meta has not confirmed publication. Check your account, then use Check status. A second post will not be sent."
        : "Meta is taking longer than expected to process the Reel. Use Check status to check again.");
      await save({ nextAttempt: new Date(Date.now() + 60_000) });
      return true;
    }
    // Recheck holds immediately before the irreversible publish request.
    const current = await db.clip.findUnique({ where: { id: clip.id }, include: { video: true } });
    if (!current || current.renderVersion !== post.renderVersion || !["passed", "approved"].includes(current.qualityStatus) || current.video.publishingPaused) {
      await save({ nextAttempt: new Date(Date.now() + 60_000) });
      return true;
    }
    await save({ status: "publishing", publishAttempted: true, progress: 0.9, phaseStartedAt: new Date() });
    publishingNow = true;
    if (post.platform === "instagram") {
      const result = await metaRequest<{ id: string }>(`${destination}/media_publish`, token, { creation_id: post.remoteId }, "POST");
      if (!/^\d+$/.test(result.id)) throw new Error("Meta did not confirm the published media ID. Use Check status.");
      await save({ status: "published", publishedId: result.id, progress: 1, error: null });
      // The post is confirmed even if its optional permalink lookup fails.
      try {
        const media = await metaRequest<{ permalink?: string }>(result.id, token, { fields: "permalink" });
        if (media.permalink && /^https:\/\/(www\.)?instagram\.com\//.test(media.permalink)) await save({ publishedUrl: media.permalink });
      } catch { /* Published state remains authoritative. */ }
    } else {
      const result = await metaRequest<{ success: boolean }>(`${destination}/video_reels`, token, { video_id: post.remoteId, upload_phase: "finish", video_state: "PUBLISHED",
        description: post.caption, is_ai_generated: String(post.aiGenerated) }, "POST");
      if (!result.success) throw new Error("Meta did not confirm publication. Use Check status.");
      await save({ nextAttempt: new Date(Date.now() + 60_000) });
    }
  } catch (error) {
    // An explicit auth/permission/rate-limit rejection confirms no publication.
    // A timeout or unknown response keeps the publish lock for reconciliation.
    const rejected = publishingNow && error instanceof MetaApiError && [4, 10, 17, 32, 190, 200, 299, 613, 80001].includes(error.code);
    await save({ status: "attention", ...(rejected ? { publishAttempted: false } : {}),
      error: error instanceof Error ? error.message : "Meta publishing failed. Review this post in Exports." });
  }
  return true;
}

export async function recoverMetaReels() {
  await db.metaConnectionGrant.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await db.metaReelPost.updateMany({ where: { status: { in: ["initializing", "uploading", "processing", "publishing"] } }, data: { nextAttempt: new Date() } });
}
