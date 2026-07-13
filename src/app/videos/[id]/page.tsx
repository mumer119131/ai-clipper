import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/ytdlp";
import { excerptFor } from "@/lib/excerpt";
import type { Segment } from "@/lib/pipeline/types";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft } from "lucide-react";
import { PipelineView } from "./pipeline-view";
import { getConnectedAccount } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  processing: "bg-info/15 text-info",
  review: "bg-warning/15 text-warning",
  ready: "bg-success/15 text-success",
  failed: "bg-destructive/15 text-destructive",
  pending: "bg-muted text-muted-foreground",
};

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const video = await db.video.findUnique({
    where: { id },
    include: {
      jobs: { orderBy: { createdAt: "desc" }, take: 1 },
      clips: { orderBy: { score: "desc" } },
      transcripts: { take: 1 },
    },
  });
  if (!video) notFound();

  const youtubeConnected = Boolean(await getConnectedAccount());

  const segments: Segment[] = video.transcripts[0]
    ? JSON.parse(video.transcripts[0].segments)
    : [];

  const job = video.jobs[0] ?? null;
  const initial = {
    video: { status: video.status },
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
      hashtags: JSON.parse(c.hashtags) as string[],
      start: c.start,
      end: c.end,
      status: c.status,
      hasFile: Boolean(c.filePath),
      vertical: Boolean(c.filePath?.includes("/renders/")),
      excerpt: excerptFor(segments, c.start, c.end),
      youtubeUrl: c.youtubeUrl,
    })),
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 md:px-8 md:py-12">
      <Link
        href="/library"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Library
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {video.thumbnail && (
          <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl shadow-soft sm:w-64">
            <Image src={video.thumbnail} alt="" fill sizes="256px" className="object-cover" unoptimized />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-semibold leading-snug">{video.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {video.channel ? `${video.channel} · ` : ""}
            <span className="tabular-nums">{formatDuration(video.duration)}</span>
          </p>
          <Badge className={`mt-3 ${STATUS_STYLES[video.status] ?? STATUS_STYLES.pending}`}>
            {video.status}
          </Badge>
        </div>
      </div>

      <PipelineView videoId={video.id} initial={initial} youtubeConnected={youtubeConnected} />
    </div>
  );
}
