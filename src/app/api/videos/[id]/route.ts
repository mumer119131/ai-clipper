import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { excerptFor } from "@/lib/excerpt";
import type { Segment } from "@/lib/pipeline/types";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const video = await db.video.findUnique({
    where: { id },
    include: {
      jobs: { orderBy: { createdAt: "desc" }, take: 1 },
      clips: { orderBy: { score: "desc" } },
      transcripts: { take: 1 },
    },
  });
  if (!video) return NextResponse.json({ error: "not found" }, { status: 404 });

  const segments: Segment[] = video.transcripts[0]
    ? JSON.parse(video.transcripts[0].segments)
    : [];

  const job = video.jobs[0] ?? null;
  return NextResponse.json({
    video: {
      id: video.id,
      title: video.title,
      channel: video.channel,
      duration: video.duration,
      thumbnail: video.thumbnail,
      status: video.status,
    },
    job: job && {
      id: job.id,
      stage: job.stage,
      status: job.status,
      progress: job.progress,
      error: job.error,
      logs: JSON.parse(job.logs),
    },
    clips: video.clips.map((c) => ({
      id: c.id,
      title: c.title,
      hook: c.hook,
      reason: c.reason,
      category: c.category,
      score: c.score,
      hashtags: JSON.parse(c.hashtags),
      start: c.start,
      end: c.end,
      status: c.status,
      hasFile: Boolean(c.filePath),
      vertical: Boolean(c.filePath?.includes("/renders/")),
      excerpt: excerptFor(segments, c.start, c.end),
      youtubeUrl: c.youtubeUrl,
    })),
  });
}
