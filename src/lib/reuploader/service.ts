import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { readAutopilot } from "@/lib/autopilot";
import { upcomingSlots } from "@/lib/schedule";
import { availableYoutubeSlots } from "@/lib/pipeline/youtube-schedule";
import { queueMetaReel } from "@/lib/meta-publishing";
import { prepareReupload } from "@/lib/reuploader/media";
import { parsePlatforms, reuploadSource, type Destination, type ReuploadPlatform } from "./source";
import type { ReuploadJob } from "@prisma/client";
export type Outcome = { state: string; error?: string; url?: string; progress?: number };
export type Results = { media?: { width: number; height: number; duration: number }; posts?: Partial<Record<ReuploadPlatform, Outcome>> };
export const outcome = (job: { results: string }): Results => { try { return JSON.parse(job.results); } catch { return {}; } };
export async function channelDestinations(creatorChannelId: string): Promise<Destination[]> {
  const [yt, meta] = await Promise.all([db.youtubeAccount.findUnique({ where: { id: creatorChannelId } }), db.metaAccount.findUnique({ where: { id: creatorChannelId } })]);
  return [yt?.channelId ? { platform: "youtube" as const, id: yt.channelId, name: yt.channelTitle || "YouTube" } : null,
    meta ? { platform: "facebook" as const, id: meta.pageId, name: meta.pageName } : null,
    meta?.instagramId ? { platform: "instagram" as const, id: meta.instagramId, name: meta.instagramUsername || "Instagram" } : null].filter((d): d is Destination => d !== null);
}
export async function enqueueReupload(input: { routeId: string; url: string; caption?: string; requestedBy?: string; interactionId?: string; discordChannelId?: string }) {
  const source = reuploadSource(input.url);
  const route = await db.reuploadRoute.findUnique({ where: { id: input.routeId } });
  if (!route?.enabled) throw Error("This route is disabled or no longer exists.");
  const platforms = parsePlatforms(route.platforms);
  const connected = await channelDestinations(route.creatorChannelId);
  const destinations = platforms.map(platform => { const destination = connected.find(d => d.platform === platform); if (!destination) throw Error(`Connect ${platform} in this creator channel's Settings first.`); return destination; });
  const dedupeKey = createHash("sha256").update(`${route.creatorChannelId}:${source.platform}:${source.id}`).digest("hex");
  const duplicate = await db.reuploadJob.findUnique({ where: { dedupeKey } });
  if (duplicate) return { job: duplicate, duplicate: true };
  // Admission limit protects the existing clipping queue and disk from an accidental flood.
  if (await db.reuploadJob.count({ where: { status: { in: ["queued", "downloading", "dispatching", "review", "publishing"] } } }) >= 100) throw Error("Reuploader already has 100 pending videos. Finish or cancel some before adding more.");
  try {
    const job = await db.reuploadJob.create({ data: { creatorChannelId: route.creatorChannelId, routeName: route.name, sourceUrl: source.url, sourcePlatform: source.platform, dedupeKey, destinations: JSON.stringify(destinations), delivery: route.delivery, caption: (input.caption || "").trim().slice(0, 2200), requestedBy: input.requestedBy?.slice(0, 100), interactionId: input.interactionId, discordChannelId: input.discordChannelId } });
    return { job, duplicate: false };
  } catch (error) { const existing = await db.reuploadJob.findUnique({ where: { dedupeKey } }); if (existing) return { job: existing, duplicate: true }; throw error; }
}
async function dispatch(job: ReuploadJob) {
  const results = outcome(job), media = results.media;
  if (!job.videoId || !media) throw Error("Prepared video is missing. Retry the download.");
  const clip = await db.clip.findFirst({ where: { videoId: job.videoId } });
  if (!clip) throw Error("The prepared video was deleted.");
  const selected: Destination[] = JSON.parse(job.destinations);
  const current = await channelDestinations(job.creatorChannelId);
  const account = await db.youtubeAccount.findUnique({ where: { id: job.creatorChannelId } });
  const preset = readAutopilot(account?.autopilotPreset ?? null);
  results.posts ??= {};
  for (const destination of selected) {
    const platform = destination.platform;
    // Existing reservations are authoritative, including after a crash between queueing and saving results.
    const existing = platform === "youtube" ? await db.youtubeUpload.findUnique({ where: { clipId: clip.id } }) : await db.metaReelPost.findUnique({ where: { clipId_platform: { clipId: clip.id, platform } } });
    if (existing) continue;
    try {
      if (!current.some(d => d.platform === platform && d.id === destination.id)) throw Error("Connection changed. Reconnect the original destination before retrying.");
      if (platform === "youtube" && (media.duration > 180 || media.width >= media.height)) throw Error("YouTube Shorts requires portrait video up to 3 minutes. The original framing is preserved.");
      if (platform === "facebook" && (media.duration < 3 || media.duration > 90)) throw Error("Facebook Reels currently supports 3–90 seconds in this app.");
      if (platform === "instagram" && media.duration < 3) throw Error("Instagram Reels needs at least 3 seconds.");
      if (platform === "youtube") {
        await db.$transaction(async tx => {
          const connection = await tx.youtubeAccount.findUnique({ where: { id: job.creatorChannelId } });
          if (connection?.channelId !== destination.id) throw Error("YouTube connection changed.");
          if (await tx.youtubeUpload.findUnique({ where: { clipId: clip.id } })) return;
          const slot = job.delivery === "schedule" ? (await availableYoutubeSlots(tx, job.creatorChannelId, destination.id, preset.slots))[0] : null;
          if (job.delivery === "schedule" && !slot) throw Error("No free YouTube posting slots in the next 90 days.");
          await tx.youtubeUpload.create({ data: { clipId: clip.id, channelId: destination.id, mode: job.delivery === "schedule" ? "scheduled" : "public", slot, scheduleSettings: JSON.stringify({ slots: preset.slots, madeForKids: preset.madeForKids }) } });
        });
      } else {
        const candidates = job.delivery === "schedule" ? upcomingSlots(Date.now(), 90, preset.slots.map(s => { const [h,m] = s.split(":").map(Number); return { h,m }; })).filter(t => t >= Date.now() + 3600_000).map(t => new Date(t)) : undefined;
        await queueMetaReel(clip.id, { platform, destinationId: destination.id, caption: job.caption || job.title, aiGenerated: false, scheduledAt: new Date(), slotCandidates: candidates });
      }
      results.posts[platform] = { state: "queued" };
    } catch (error) { results.posts[platform] = { state: "attention", error: error instanceof Error ? error.message : "Could not queue this platform." }; }
  }
  await db.reuploadJob.updateMany({ where: { id: job.id, status: "dispatching" }, data: { status: "publishing", results: JSON.stringify(results), leaseUntil: null } });
}
export async function processReupload(): Promise<boolean> {
  const now = new Date();
  // Leases allow a restarted server to resume without resetting a live worker's job.
  await db.reuploadJob.updateMany({ where: { status: "downloading", leaseUntil: { lt: now } }, data: { status: "queued", leaseUntil: null } });
  const job = await db.reuploadJob.findFirst({ where: { OR: [{ status: "queued" }, { status: "dispatching", leaseUntil: { lt: now } }] }, orderBy: { createdAt: "asc" } });
  if (!job) return false;
  const claim = await db.reuploadJob.updateMany({ where: { id: job.id, status: job.status, leaseUntil: job.leaseUntil }, data: { status: job.videoId ? "dispatching" : "downloading", error: null, leaseUntil: new Date(Date.now() + 120_000) } });
  if (!claim.count) return true;
  const controller = new AbortController(); let checking = false; let lastProgress = 0;
  const heartbeat = setInterval(() => { if (checking) return; checking = true; void (async () => {
    const row = await db.reuploadJob.findUnique({ where: { id: job.id }, select: { status: true } });
    if (row?.status === "cancelled") controller.abort();
    else await db.reuploadJob.updateMany({ where: { id: job.id, status: { in: ["downloading", "dispatching"] } }, data: { leaseUntil: new Date(Date.now() + 120_000) } });
  })().catch(() => controller.abort()).finally(() => { checking = false; }); }, 5000);
  try {
    if (!job.videoId) {
      const media = await prepareReupload(job.id, job.sourceUrl, controller.signal, value => { if (Date.now() - lastProgress < 1500 && value < 1) return; lastProgress = Date.now(); void db.reuploadJob.updateMany({ where: { id: job.id, status: "downloading" }, data: { progress: value } }).catch(() => {}); });
      const ready = await db.$transaction(async tx => {
        if ((await tx.reuploadJob.findUnique({ where: { id: job.id } }))?.status !== "downloading") return null;
        const title = media.title;
        const video = await tx.video.create({ data: { sourceType: "reupload", ytId: `reupload-${job.id}`, url: job.sourceUrl, title, duration: Math.ceil(media.duration), creatorChannelId: job.creatorChannelId, status: "ready", clips: { create: { title, ytTitle: title.slice(0, 100), ytDescription: job.caption || title, start: 0, end: media.duration, status: "done", filePath: media.file, rawPath: media.source, renderVersion: randomUUID(), qualityStatus: "passed", qualityReviewedAt: new Date(), qualityReport: JSON.stringify({ source: "direct-reupload", technicalValidation: "passed" }) } } } });
        return tx.reuploadJob.update({ where: { id: job.id }, data: { videoId: video.id, title, progress: 1, status: job.delivery === "review" ? "review" : "dispatching", results: JSON.stringify({ media: { width: media.width, height: media.height, duration: media.duration } }), leaseUntil: job.delivery === "review" ? null : new Date(Date.now() + 120_000) } });
      });
      if (!ready || ready.status === "review") return true;
      await dispatch(ready);
    } else await dispatch({ ...job, status: "dispatching" });
  } catch (error) {
    await db.reuploadJob.updateMany({ where: { id: job.id, status: { not: "cancelled" } }, data: { status: "failed", error: error instanceof Error ? error.message : "Reupload failed.", leaseUntil: null } });
  } finally { clearInterval(heartbeat); }
  return true;
}
export async function reconcileReuploads(): Promise<boolean> {
  const jobs = await db.reuploadJob.findMany({ where: { status: "publishing" }, take: 100, orderBy: { updatedAt: "asc" } });
  for (const job of jobs) {
    const clip = job.videoId ? await db.clip.findFirst({ where: { videoId: job.videoId }, include: { youtubeUpload: true, metaPosts: true } }) : null;
    if (!clip) { await db.reuploadJob.update({ where: { id: job.id }, data: { status: "failed", error: "Prepared video no longer exists." } }); continue; }
    const results = outcome(job); results.posts ??= {};
    for (const d of JSON.parse(job.destinations) as Destination[]) {
      if (d.platform === "youtube" && clip.youtubeUpload) {
        const post = clip.youtubeUpload;
        results.posts.youtube = { state: post.status === "done" ? "published" : post.status, error: post.error ?? undefined, url: clip.youtubeUrl ?? undefined, progress: post.status === "done" ? 1 : undefined };
      } else if (d.platform !== "youtube") {
        const post = clip.metaPosts.find(p => p.platform === d.platform);
        if (post) results.posts[d.platform] = { state: post.status, error: post.error ?? undefined, url: post.publishedUrl ?? undefined, progress: post.progress };
      }
    }
    const posts = Object.values(results.posts);
    const terminal = posts.length === (JSON.parse(job.destinations) as Destination[]).length && posts.every(p => ["published", "attention", "skipped", "cancelled"].includes(p.state));
    const status = terminal ? posts.every(p => p.state === "published") ? "done" : "partial" : "publishing";
    if (job.results !== JSON.stringify(results) || job.status !== status) await db.reuploadJob.update({ where: { id: job.id }, data: { results: JSON.stringify(results), status } });
  }
  return false; // status polling must yield, even with scheduled posts in the queue
}
export async function changeReupload(id: string, creatorChannelId: string, action: "approve-now" | "approve-schedule" | "retry" | "cancel") {
  const job = await db.reuploadJob.findFirst({ where: { id, creatorChannelId } });
  if (!job) throw Error("Reupload not found in this creator channel.");
  if (action === "cancel") {
    const changed = await db.reuploadJob.updateMany({ where: { id, status: { in: ["queued", "downloading", "review", "failed"] } }, data: { status: "cancelled", leaseUntil: null } });
    if (!changed.count) throw Error("This video has entered publishing. Manage its individual posts before cancelling.");
    return;
  }
  if (action.startsWith("approve")) {
    const changed = await db.reuploadJob.updateMany({ where: { id, status: "review" }, data: { status: "queued", delivery: action === "approve-now" ? "now" : "schedule", leaseUntil: null } });
    if (!changed.count) throw Error("This video is no longer waiting for review."); return;
  }
  if (!["failed", "partial", "cancelled"].includes(job.status)) throw Error("Only failed, partially completed, or cancelled jobs can be retried.");
  const clip = job.videoId ? await db.clip.findFirst({ where: { videoId: job.videoId }, include: { metaPosts: true, youtubeUpload: true } }) : null;
  if (clip) {
    // Preserve resumable state and remote IDs; never clear an ambiguous Meta publish latch.
    if (clip.youtubeUpload?.status === "attention") await db.youtubeUpload.update({ where: { clipId: clip.id }, data: { status: clip.youtubeUpload.videoId ? "checking" : "pending", nextAttempt: new Date(), error: null } });
    for (const p of clip.metaPosts) if (p.status === "attention" && !p.publishAttempted) await db.metaReelPost.update({ where: { id: p.id }, data: { status: p.remoteId ? "processing" : "queued", nextAttempt: new Date(), error: null } });
  }
  await db.reuploadJob.updateMany({ where: { id, status: job.status }, data: { status: job.delivery === "review" && job.videoId ? "review" : "queued", error: null, leaseUntil: null } });
}
