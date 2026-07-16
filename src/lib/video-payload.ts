import { db } from "@/lib/db";
import { excerptFor } from "@/lib/excerpt";
import { isRenderedPath } from "@/lib/pipeline/download";
import { renderTranscriptLines } from "@/lib/pipeline/manual";
import { effectiveClipSettings, parseSettings, pickRenderStyle } from "@/lib/generation-settings";
import type { Segment } from "@/lib/pipeline/types";

export type VideoPayload = Awaited<ReturnType<typeof buildVideoPayload>>;

/** Single source of truth for the video page + status API payload. */
export async function buildVideoPayload(videoId: string) {
  const video = await db.video.findUnique({
    where: { id: videoId },
    include: {
      jobs: { orderBy: { createdAt: "desc" }, take: 1 },
      clips: { orderBy: { score: "desc" } },
      transcripts: { take: 1 },
    },
  });
  if (!video) return null;

  const segments: Segment[] = video.transcripts[0]
    ? JSON.parse(video.transcripts[0].segments)
    : [];
  const job = video.jobs[0] ?? null;

  // Only ship the (large) self-mode transcript when the job is actually waiting
  // on it. The client splits it into copy-paste parts sized to its AI's input
  // limit, so we send the raw pieces rather than a single pre-built prompt.
  const settings = parseSettings(video.settings);
  const clipFinder =
    job?.stage === "manual" && segments.length > 0
      ? {
          title: video.title,
          lines: renderTranscriptLines(segments),
          minLength: settings.minLength,
          maxLength: settings.maxLength,
          clipCount: settings.clipCount,
        }
      : null;

  return {
    video: {
      status: video.status,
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
      hashtags: JSON.parse(c.hashtags) as string[],
      start: c.start,
      end: c.end,
      status: c.status,
      hasFile: Boolean(c.filePath),
      vertical: isRenderedPath(c.filePath),
      excerpt: excerptFor(segments, c.start, c.end),
      youtubeUrl: c.youtubeUrl,
      tiktokUrl: c.tiktokUrl,
      tiktokPosted: Boolean(c.tiktokPublishId),
      scheduledAt: c.scheduledAt ? c.scheduledAt.toISOString() : null,
      // Effective visual style for this clip (video settings + any clip override)
      renderStyle: pickRenderStyle(effectiveClipSettings(settings, c.settings)),
    })),
  };
}
