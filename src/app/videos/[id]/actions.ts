"use server";

import { rm } from "fs/promises";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { readAutopilot } from "@/lib/autopilot";
import { deletingProjects, manualYoutubeUploads, schedulingYoutubeClips } from "@/lib/pipeline/project-activity";
import { youtubeCanQueue } from "@/lib/publishing-plan";
import { qualityAllowsUpload } from "@/lib/quality";
import { availableYoutubeSlots, canScheduleExport, youtubeClipDestination, type YoutubeScheduleSettings } from "@/lib/pipeline/youtube-schedule";
import { YOUTUBE_RETRY_NOW } from "@/lib/youtube-quota";
import {
  parseSettings,
  renderStyleOverrides,
  type RenderStyle,
} from "@/lib/generation-settings";

export async function retryJob(videoId: string): Promise<void> {
  const queued = await db.$transaction(async (tx) => {
    const job = await tx.job.findFirst({ where: { videoId }, orderBy: { createdAt: "desc" } });
    if (job?.status !== "failed") return false;

    // The worker resumes the analysis or finalize pass according to this stage.
    await tx.job.update({
      where: { id: job.id },
      data: { status: "queued", progress: 0, error: null },
    });
    await tx.video.update({ where: { id: videoId }, data: { status: "processing" } });
    return true;
  });
  if (queued) revalidatePath(`/videos/${videoId}`);
}

/** Approve / reject / un-reject a suggested clip during review. */
export async function setClipApproval(
  clipId: string,
  approved: boolean,
): Promise<void> {
  const clip = await db.clip.findUnique({ where: { id: clipId } });
  if (!clip) return;
  // Rendered clips can't be un-approved from here — they're already done.
  if (clip.status === "done" || clip.status === "rendering") return;
  await db.clip.update({
    where: { id: clipId },
    data: { status: approved ? "approved" : "rejected" },
  });
  revalidatePath(`/videos/${clip.videoId}`);
}

export async function approveAllClips(videoId: string): Promise<void> {
  await db.clip.updateMany({
    where: { videoId, status: "suggested" },
    data: { status: "approved" },
  });
  revalidatePath(`/videos/${videoId}`);
}

/** Change a clip's in/out points. Invalidates its downloaded/rendered files. */
export async function setClipBounds(
  clipId: string,
  start: number,
  end: number,
): Promise<{ ok: boolean; message: string }> {
  const clip = await db.clip.findUnique({
    where: { id: clipId },
    include: { video: true },
  });
  if (!clip) return { ok: false, message: "Clip not found." };

  const safeStart = Math.max(0, Math.min(start, clip.video.duration - 10));
  const safeEnd = Math.min(clip.video.duration, Math.max(end, safeStart + 10));
  if (safeEnd - safeStart < 10) return { ok: false, message: "Clip must be at least 10 seconds." };
  if (safeEnd - safeStart > 300) return { ok: false, message: "Clip can't be longer than 5 minutes." };

  const boundsChanged =
    Math.abs(safeStart - clip.start) > 0.05 || Math.abs(safeEnd - clip.end) > 0.05;

  if (boundsChanged) {
    if (await db.metaReelPost.count({ where: { clipId, status: { in: ["queued", "initializing", "uploading", "processing", "publishing"] } } })) {
      return { ok: false, message: "Cancel the Meta schedule or wait for its upload before editing this clip." };
    }
    if (["scheduled", "submitting", "submitted"].includes(clip.tiktokStatus ?? "")) {
      return { ok: false, message: "Cancel the TikTok schedule or wait for its upload before editing this clip." };
    }
    // Old footage no longer matches — delete stale files and force a re-download
    for (const p of [clip.rawPath, clip.filePath]) {
      if (p) await rm(p, { force: true }).catch(() => {});
    }
    await db.clip.update({
      where: { id: clipId },
      data: {
        start: safeStart,
        end: safeEnd,
        rawPath: null,
        filePath: null,
        // A trimmed clip is implicitly one you want — mark approved
        status: "approved",
      },
    });
  }

  revalidatePath(`/videos/${clip.videoId}`);
  return { ok: true, message: boundsChanged ? "Trim saved — clip will re-render." : "No change." };
}

async function queueFinalize(tx: Prisma.TransactionClient, videoId: string, rerender?: {
  id: string;
  settings?: string | null;
  effects?: null;
}) {
  const job = await tx.job.findFirst({ where: { videoId }, orderBy: { createdAt: "desc" } });
  if (!job) return { ok: false, message: "No job found for this video." };
  const active = job.status === "running" || job.status === "queued";
  if (active && (!rerender || !["finalize", "download", "render"].includes(job.stage))) {
    return { ok: false, message: "The pipeline is already running." };
  }

  if (rerender) {
    const { id, ...style } = rerender;
    const updated = await tx.clip.updateMany({
      where: { id, status: "done", NOT: { youtubeUpload: { is: { OR: [{ status: "uploading" }, { session: { not: null } }] } } },
        OR: [{ tiktokStatus: null }, { tiktokStatus: { notIn: ["scheduled", "submitting", "submitted"] } }],
        metaPosts: { none: { status: { in: ["queued", "initializing", "uploading", "processing", "publishing"] } } },
      },
      data: { status: "approved", ...style },
    });
    if (updated.count === 0) return { ok: false, message: "Cancel queued social posts or wait for the clip's render or upload before re-rendering." };
    if (active) return { ok: true, message: "Re-render queued. You can keep using the current export." };
  }
  const approved = await tx.clip.count({ where: { videoId, status: { in: ["approved", "rendering"] } } });
  if (approved === 0) return { ok: false, message: "Approve at least one clip first." };

  await tx.job.update({
    where: { id: job.id },
    data: { status: "queued", stage: "finalize", progress: 0, error: null },
  });
  await tx.video.update({ where: { id: videoId }, data: { status: "processing" } });
  return { ok: true, message: `Rendering ${approved} clip(s)…` };
}

export async function scheduleYoutubeExports(videoId: string, channelId: string, clipIds: string[], mode: "scheduled" | "public" = "scheduled") {
  if (!["scheduled", "public"].includes(mode) || !Array.isArray(clipIds) || clipIds.length > 500) return { ok: false, message: "Invalid publishing batch." };
  if (deletingProjects.has(videoId)) return { ok: false, message: "This project is being deleted." };

  const locked: string[] = [];
  try {
    const result = await db.$transaction(async (tx) => {
      const video = await tx.video.findUnique({
        where: { id: videoId },
        select: {
          publishingPaused: true,
          creatorChannelId: true,
          clips: {
            where: { id: { in: clipIds }, status: "done", youtubeUpload: { is: null } },
            orderBy: [{ score: "desc" }, { start: "asc" }, { id: "asc" }],
            select: {
              id: true, status: true, qualityStatus: true, filePath: true, youtubeId: true, youtubeUrl: true, scheduledAt: true,
              youtubeUpload: { select: { clipId: true } },
            },
          },
        },
      });
      if (!video) return { ok: false, message: "Project not found." };
      const account = await tx.youtubeAccount.findUnique({
        where: { id: video.creatorChannelId },
        select: { channelId: true, autopilotPreset: true },
      });
      if (!channelId || account?.channelId !== channelId) {
        return { ok: false, message: "The YouTube connection changed. Refresh this page before scheduling." };
      }

      let heldForReview = 0;
      for (const clip of video.clips) {
        if (!youtubeCanQueue(clip.qualityStatus, mode) || !canScheduleExport(clip) || manualYoutubeUploads.has(clip.id) || schedulingYoutubeClips.has(clip.id)) continue;
        schedulingYoutubeClips.add(clip.id);
        locked.push(clip.id);
        if (!qualityAllowsUpload(clip.qualityStatus)) heldForReview++;
      }
      if (!locked.length) return { ok: true, message: "No finished clips are available to schedule." };

      const { slots, madeForKids } = readAutopilot(account.autopilotPreset);
      const settings: YoutubeScheduleSettings = { slots, madeForKids };
      const scheduleSettings = JSON.stringify(settings);
      const available = mode === "scheduled" ? await availableYoutubeSlots(tx, video.creatorChannelId, channelId, slots) : [];
      if (mode === "scheduled" && available.length < locked.length) {
        return { ok: false, message: "There aren’t enough free posting times in the next 90 days for this batch." };
      }
      const { count } = await tx.youtubeUpload.createMany({
        data: locked.map((clipId, index) => ({
          clipId, channelId, mode, slot: mode === "scheduled" ? available[index] : null, scheduleSettings,
        })),
      });
      const clips = count === 1 ? "clip" : "clips";
      return { ok: true, count, heldForReview, message: `Queued ${count} ${clips} for YouTube.${heldForReview ? ` ${heldForReview} waiting for quality approval.` : ""}${video.publishingPaused ? " Resume uploads in the YouTube queue when ready." : ""}` };
    });
    if (result.ok) revalidatePath(`/videos/${videoId}`);
    return result;
  } finally {
    for (const clipId of locked) schedulingYoutubeClips.delete(clipId);
  }
}

export async function setYoutubeUploadsPaused(videoId: string, paused: boolean) {
  await db.video.updateMany({
    where: { id: videoId, OR: [{ autopilot: { not: null } }, { clips: { some: { youtubeUpload: { isNot: null } } } }, { clips: { some: { metaPosts: { some: {} } } } }] },
    data: { publishingPaused: paused },
  });
  revalidatePath(`/videos/${videoId}`);
}

export async function updateAutopilotUpload(clipId: string, action: "retry" | "skip" | "restore") {
  if (!["retry", "skip", "restore"].includes(action)) return { ok: false, message: "Unknown upload action." };
  const result = await db.youtubeUpload.updateMany({
    where: {
      clipId,
      ...(action === "retry" ? { OR: [
          { status: "attention" },
          { status: { in: ["pending", "checking"] }, error: { not: null }, nextAttempt: { not: new Date(YOUTUBE_RETRY_NOW) } },
        ] } :
        action === "restore" ? { status: "skipped", clip: { youtubeId: null } } :
          { status: { in: ["pending", "attention"] }, session: null, videoId: null }),
    },
    data: {
      status: action === "skip" ? "skipped" : "pending",
      ...(action !== "retry" && { error: null }),
      attempts: 0,
      nextAttempt: action === "retry" ? new Date(YOUTUBE_RETRY_NOW) : new Date(),
      ...(action === "skip" && { slot: null }),
    },
  });
  return result.count
    ? { ok: true, message: action === "skip" ? "Upload skipped." : "Upload queued." }
    : { ok: false, message: "The upload changed. Refresh to see its current status." };
}

export async function rescheduleAutopilotUpload(clipId: string, iso: string) {
  const time = Date.parse(iso);
  if (!Number.isFinite(time) || time < Date.now() + 60 * 60_000) {
    return { ok: false, message: "Choose a time at least an hour from now." };
  }
  const slot = new Date(Math.floor(time / 60_000) * 60_000);
  const end = new Date(slot.getTime() + 60_000);
  try {
    return await db.$transaction(async (tx) => {
      const upload = await tx.youtubeUpload.findUnique({ where: { clipId }, include: { clip: { select: { video: { select: { creatorChannelId: true } } } } } });
      if (!upload) return { ok: false, message: "Upload no longer exists." };
      const taken = await tx.clip.findFirst({
        where: { ...youtubeClipDestination(upload.clip.video.creatorChannelId, upload.channelId), scheduledAt: { gte: slot, lt: end } },
        select: { id: true },
      });
      if (taken) return { ok: false, message: "That posting time is already taken." };
      const result = await tx.youtubeUpload.updateMany({
        where: { clipId, mode: "scheduled", status: { in: ["pending", "attention"] }, session: null, videoId: null },
        data: { slot },
      });
      return result.count ? { ok: true, message: "Posting time reserved." }
        : { ok: false, message: "Posting time can be edited before the upload starts." };
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return { ok: false, message: "That posting time is already taken." };
    throw err;
  }
}

/** Queue the finalize pass: download + render everything approved. */
export async function renderApprovedClips(videoId: string): Promise<{ ok: boolean; message: string }> {
  const result = await db.$transaction((tx) => queueFinalize(tx, videoId));
  if (result.ok) revalidatePath(`/videos/${videoId}`);
  return result;
}

/**
 * Re-render one finished clip. With `override`, first save a validated per-clip
 * style override (caption/crop/watermark) so only this clip changes; without it,
 * a plain re-render that also lets sound effects be re-decided.
 */
export async function rerenderClip(
  clipId: string,
  override?: RenderStyle | null,
): Promise<{ ok: boolean; message: string }> {
  const clip = await db.clip.findUnique({ where: { id: clipId }, include: { video: true } });
  if (!clip) return { ok: false, message: "Clip not found." };

  // Keep the current export available while the replacement renders.
  const rerender: { id: string; settings?: string | null; effects?: null } = { id: clip.id };
  if (override !== undefined) {
    // Sanitize the override by merging it onto the video's settings and
    // re-extracting the clean, clamped style subset. Preserve sound effects.
    const base = parseSettings(clip.video.settings);
    rerender.settings = override ? renderStyleOverrides(base, override) : null;
  } else {
    rerender.effects = null; // plain re-render: re-decide sound effects
  }

  const result = await db.$transaction((tx) => queueFinalize(tx, clip.videoId, rerender));
  if (result.ok) revalidatePath(`/videos/${clip.videoId}`);
  return result;
}

export async function saveReviewClipStyle(clipId: string, style: RenderStyle | null) {
  const result = await db.$transaction(async (tx) => {
    const clip = await tx.clip.findUnique({ where: { id: clipId }, include: { video: true } });
    if (!clip) return { ok: false, message: "Clip not found." };
    const job = await tx.job.findFirst({ where: { videoId: clip.videoId }, orderBy: { createdAt: "desc" } });
    if (job?.status === "queued" || job?.status === "running" || !["suggested", "approved", "rejected"].includes(clip.status)) {
      return { ok: false, message: "Style can be saved while reviewing this clip." };
    }
    await tx.clip.update({
      where: { id: clipId },
      data: { settings: style ? renderStyleOverrides(parseSettings(clip.video.settings), style) : null },
    });
    return { ok: true, message: "Clip style saved.", videoId: clip.videoId };
  });
  if (result.videoId) revalidatePath(`/videos/${result.videoId}`);
  return result;
}

export async function saveProjectRenderStyle(videoId: string, style: RenderStyle) {
  const result = await db.$transaction(async (tx) => {
    const video = await tx.video.findUnique({ where: { id: videoId } });
    if (!video) return { ok: false, message: "Project not found." };
    const job = await tx.job.findFirst({ where: { videoId }, orderBy: { createdAt: "desc" } });
    if (job?.status === "queued" || job?.status === "running") {
      return { ok: false, message: "Project style can be saved once the current job pauses." };
    }
    const base = parseSettings(video.settings);
    const overrides = renderStyleOverrides(base, style);
    await tx.video.update({
      where: { id: videoId },
      data: { settings: JSON.stringify({ ...base, ...JSON.parse(overrides ?? "{}") }) },
    });
    return { ok: true, message: "Project style saved." };
  });
  if (result.ok) revalidatePath(`/videos/${videoId}`);
  return result;
}

/** Self clip finder: parse the JSON the user pasted from their own AI. */
export async function submitClipFinderOutput(
  videoId: string,
  raw: string,
): Promise<{ ok: boolean; message: string }> {
  const { parseClipFinderOutput } = await import("@/lib/pipeline/manual");
  const { parseSettings } = await import("@/lib/generation-settings");

  const video = await db.video.findUnique({
    where: { id: videoId },
    include: { transcripts: { take: 1 }, jobs: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!video) return { ok: false, message: "Video not found." };
  if (!video.transcripts[0]) return { ok: false, message: "Transcript not ready yet." };
  const job = video.jobs[0];
  if (job?.stage !== "manual" || job.status !== "awaiting") {
    return { ok: false, message: "This video is no longer waiting for AI output." };
  }

  const segments = JSON.parse(video.transcripts[0].segments);
  const settings = parseSettings(video.settings);

  let specs;
  try {
    specs = parseClipFinderOutput(raw, segments, settings);
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Could not parse the output." };
  }

  const submitted = await db.$transaction(async (tx) => {
    const { count } = await tx.job.updateMany({
      where: { id: job.id, stage: "manual", status: "awaiting" },
      data: { stage: "review", status: "awaiting", progress: 0, error: null },
    });
    if (!count) return false;
    await tx.clip.deleteMany({ where: { videoId, status: "suggested" } });
    await tx.clip.createMany({
      data: specs.map((spec) => ({
        videoId,
        start: spec.start,
        end: spec.end,
        title: spec.title,
        hook: spec.hook,
        reason: spec.reason,
        category: spec.category,
        score: spec.score,
        hashtags: JSON.stringify(spec.hashtags),
        ytTitle: spec.ytTitle,
        ytDescription: spec.ytDescription,
        status: "suggested",
      })),
    });
    return true;
  });
  if (!submitted) {
    return { ok: false, message: "This video is no longer waiting for AI output." };
  }
  revalidatePath(`/videos/${videoId}`);
  return { ok: true, message: `Loaded ${specs.length} clip(s) — review them below.` };
}

/**
 * Title + description for the publish dialog. Returns cached AI metadata if
 * present; otherwise generates it (when a provider is configured) and caches
 * it, or falls back to the clip's hook + hashtags.
 */
export async function prepareClipMetadata(
  clipId: string,
): Promise<{ title: string; description: string; generated: boolean }> {
  const clip = await db.clip.findUnique({
    where: { id: clipId },
    include: { video: { include: { transcripts: { take: 1 }, creatorChannel: { select: { contentContext: true, streamerName: true } } } } },
  });
  if (!clip) return { title: "", description: "", generated: false };

  const hashtags: string[] = JSON.parse(clip.hashtags);
  const fallback = () => ({
    title: clip.title,
    description: [clip.hook, hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n"),
    generated: false,
  });

  // Cached from a previous open
  if (clip.ytTitle && clip.ytDescription) {
    return { title: clip.ytTitle, description: clip.ytDescription, generated: clip.video.sourceType !== "stats" };
  }

  const { defaultProvider, modelFor } = await import("@/lib/ai/providers");
  const provider = await defaultProvider();
  if (!provider) return fallback();

  try {
    const { generateYoutubeMeta } = await import("@/lib/pipeline/youtube-meta");
    const { excerptFor } = await import("@/lib/excerpt");
    const segments = clip.video.transcripts[0]
      ? JSON.parse(clip.video.transcripts[0].segments)
      : [];
    const meta = await generateYoutubeMeta({
      model: modelFor(provider),
      local: provider.kind === "ollama",
      context: { ...clip.video, contentContext: clip.video.creatorChannel.contentContext, streamerName: parseSettings(clip.video.settings).streamerName || clip.video.creatorChannel.streamerName },
      clipTitle: clip.title,
      hook: clip.hook,
      reason: clip.reason,
      category: clip.category,
      hashtags,
      excerpt: excerptFor(segments, clip.start, clip.end),
    });
    await db.clip.update({
      where: { id: clipId },
      data: { ytTitle: meta.title, ytDescription: meta.description },
    });
    return { ...meta, generated: true };
  } catch {
    return fallback();
  }
}

/** Suggested next posting slot (PKT) based on already-scheduled uploads. */
export async function getScheduleSuggestion(clipId: string): Promise<{
  iso: string;
  inputValue: string;
  label: string;
}> {
  const { toPktInputValue, formatPkt } = await import("@/lib/schedule");
  const clip = await db.clip.findUniqueOrThrow({ where: { id: clipId }, select: { video: { select: { creatorChannelId: true } } } });
  const creatorChannelId = clip.video.creatorChannelId;
  const account = await db.youtubeAccount.findUnique({ where: { id: creatorChannelId } });
  if (!account?.channelId) throw new Error("Connect a verified YouTube channel.");
  const [slot] = await availableYoutubeSlots(db, creatorChannelId, account.channelId, readAutopilot(account.autopilotPreset).slots);
  if (!slot) throw new Error("No posting slot available.");
  const ms = slot.getTime();
  return { iso: new Date(ms).toISOString(), inputValue: toPktInputValue(ms), label: formatPkt(ms) };
}
