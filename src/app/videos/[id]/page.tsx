import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/ytdlp";
import { buildVideoPayload } from "@/lib/video-payload";
import { listMusicTracks } from "@/lib/pipeline/music";
import { getConnectedAccount } from "@/lib/youtube";
import { getConnectedAccount as getTiktokAccount } from "@/lib/tiktok";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft } from "lucide-react";
import { PipelineView } from "./pipeline-view";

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
  const [video, initial, youtubeConnected, tiktokConnected, musicTracks] = await Promise.all([
    db.video.findUnique({ where: { id } }),
    buildVideoPayload(id),
    getConnectedAccount().then(Boolean),
    getTiktokAccount().then(Boolean),
    listMusicTracks(),
  ]);
  if (!video || !initial) notFound();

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

      <PipelineView
        videoId={video.id}
        initial={initial}
        youtubeConnected={youtubeConnected}
        tiktokConnected={tiktokConnected}
        musicTracks={musicTracks}
      />
    </div>
  );
}
