import { db } from "@/lib/db";
import { excerptFor } from "@/lib/excerpt";
import { buildClipFinderPrompt } from "@/lib/pipeline/manual";
import { parseSettings } from "@/lib/generation-settings";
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

  // Only build the (large) self-mode prompt when the job is actually waiting on it
  const clipFinderPrompt =
    job?.stage === "manual" && segments.length > 0
      ? buildClipFinderPrompt(segments, { title: video.title }, parseSettings(video.settings))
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
    clipFinderPrompt,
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
      vertical: Boolean(c.filePath?.includes("/renders/")),
      excerpt: excerptFor(segments, c.start, c.end),
      youtubeUrl: c.youtubeUrl,
      scheduledAt: c.scheduledAt ? c.scheduledAt.toISOString() : null,
    })),
  };
}
