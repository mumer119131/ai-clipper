import { hasNarration } from "@/lib/opening";
import { db } from "@/lib/db";
import { excerptFor } from "@/lib/excerpt";
import { isRenderedPath } from "@/lib/pipeline/download";
import { clipDownloadProgress } from "@/lib/pipeline/download-progress";
import { canScheduleExport } from "@/lib/pipeline/youtube-schedule";
import { renderTranscriptLines } from "@/lib/pipeline/manual";
import { effectiveClipSettings, parseSettings, pickRenderStyle } from "@/lib/generation-settings";
import type { Segment } from "@/lib/pipeline/types";
import { TIKTOK_SUBMISSION_TIMEOUT_MS } from "@/lib/tiktok-publishing";

export type VideoPayload = NonNullable<Awaited<ReturnType<typeof buildVideoPayload>>>;

/** Single source of truth for the video page + status API payload. */
export async function buildVideoPayload(videoId: string) {
  const video = await db.video.findUnique({
    where: { id: videoId },
    include: {
      jobs: { orderBy: { createdAt: "desc" }, take: 1 },
      clips: {
        orderBy: { score: "desc" },
        include: { youtubeUpload: { select: { status: true, error: true, slot: true, videoId: true, session: true, mode: true, nextAttempt: true } },
          metaPosts: { select: { platform: true, status: true, destinationName: true, error: true, progress: true, scheduledAt: true, publishedUrl: true, publishAttempted: true, remoteId: true } } },
      },
      transcripts: { take: 1 },
      creatorChannel: { select: { contentContext: true, streamerName: true } },
    },
  });
  if (!video) return null;

  const segments: Segment[] = video.transcripts[0]
    ? JSON.parse(video.transcripts[0].segments)
    : [];
  const job = video.jobs[0] ?? null;
  const now = Date.now();

  // Only ship the (large) self-mode transcript when the job is actually waiting
  // on it. The client splits it into copy-paste parts sized to its AI's input
  // limit, so we send the raw pieces rather than a single pre-built prompt.
  const settings = parseSettings(video.settings);
  const clipFinder =
    job?.stage === "manual" && segments.length > 0
      ? {
          title: video.title,
          streamerName: settings.streamerName || video.creatorChannel.streamerName,
          channel: video.channel,
          sourceDescription: video.sourceDescription,
          contentContext: video.creatorChannel.contentContext,
          lines: renderTranscriptLines(segments),
          minLength: settings.minLength,
          maxLength: settings.maxLength,
          clipCount: settings.clipCount,
          narration: hasNarration(settings.opening),
        }
      : null;

  return {
    video: {
      sourceType: video.sourceType,
      status: video.status,
      renderStyle: pickRenderStyle(settings),
      autopilot: Boolean(video.autopilot),
      publishingPaused: video.publishingPaused,
    },
    job: job && {
      id: job.id,
      stage: job.stage,
      status: job.status,
      progress: job.progress,
      error: job.error,
      logs: JSON.parse(job.logs) as { ts: number; stage: string; message: string }[],
    },
    clipFinder,
    clips: video.clips.map((c) => ({
      id: c.id,
      title: c.title,
      hook: c.hook,
      reason: c.reason,
      category: c.category,
      score: c.score,
      hashtags: video.sourceType === "stats" ? [] : JSON.parse(c.hashtags) as string[],
      start: c.start,
      end: c.end,
      status: c.status,
      qualityStatus: c.qualityStatus,
      metaPosts: c.metaPosts.map(({ remoteId, ...post }) => ({ ...post, hasRemote: Boolean(remoteId), scheduledAt: post.scheduledAt.toISOString() })),
      hasFile: Boolean(c.filePath),
      hasRawFile: Boolean(c.rawPath || (c.filePath && !isRenderedPath(c.filePath))),
      downloadProgress: job?.status === "running" ? clipDownloadProgress.get(c.id) ?? null : null,
      vertical: isRenderedPath(c.filePath),
      excerpt: excerptFor(segments, c.start, c.end),
      youtubeUrl: c.youtubeUrl,
      canScheduleYoutube: canScheduleExport(c),
      youtubeUpload: c.youtubeUpload && {
        status: c.youtubeUpload.status,
        mode: c.youtubeUpload.mode,
        error: c.youtubeUpload.error,
        nextAttempt: c.youtubeUpload.nextAttempt.toISOString(),
        slot: c.youtubeUpload.slot?.toISOString() ?? null,
        hasSession: Boolean(c.youtubeUpload.session),
        videoUrl: c.youtubeUpload.videoId ? `https://youtu.be/${c.youtubeUpload.videoId}` : null,
      },
      tiktokUrl: c.tiktokUrl,
      tiktokStatus: c.tiktokStatus === "submitting" && c.tiktokCheckedAt &&
        c.tiktokCheckedAt.getTime() <= now - TIKTOK_SUBMISSION_TIMEOUT_MS ? "failed" : c.tiktokStatus,
      tiktokError: c.tiktokError,
      tiktokScheduledAt: c.tiktokScheduledAt?.toISOString() ?? null,
      scheduledAt: c.scheduledAt ? c.scheduledAt.toISOString() : null,
      scheduled: c.scheduledAt !== null && c.scheduledAt.getTime() > now,
      // Effective visual style for this clip (video settings + any clip override)
      renderStyle: pickRenderStyle(effectiveClipSettings(settings, c.settings)),
      hasStyleOverride: Boolean(c.settings),
    })),
  };
}
