import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/utils";
import { isYoutubeUrl } from "@/lib/ytdlp";
import { buildVideoPayload } from "@/lib/video-payload";
import { listMusicTracks } from "@/lib/pipeline/music";
import { getConnectedAccount } from "@/lib/youtube";
import { getConnectedAccount as getTiktokAccount } from "@/lib/tiktok";
import { ArrowLeft, ExternalLink, Film } from "lucide-react";
import { PipelineView } from "./pipeline-view";
import { metaConnection } from "@/lib/meta";

export const dynamic = "force-dynamic";

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [video, initial, musicTracks] = await Promise.all([
    db.video.findUnique({ where: { id }, include: { creatorChannel: true } }),
    buildVideoPayload(id),
    listMusicTracks(),
  ]);
  if (!video || !initial) notFound();
  const [youtubeAccount, tiktokConnected, meta] = await Promise.all([
    getConnectedAccount(video.creatorChannelId), getTiktokAccount(video.creatorChannelId).then(Boolean),
    metaConnection(video.creatorChannelId),
  ]);
  const sourceUrl = isYoutubeUrl(video.url) ? video.url : null;

  return (
    <div className="workspace-page">
      <Link
        href="/library"
        className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to library
      </Link>

      <header className="flex min-w-0 flex-col items-start gap-5 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
        <div className="relative flex aspect-video w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-card sm:w-52 sm:rounded-2xl">
          {video.thumbnail ? (
            <Image src={video.thumbnail} alt="" fill sizes="(max-width: 639px) 80px, 208px" className="object-cover" unoptimized />
          ) : <Film className="size-7 text-muted-foreground" aria-hidden />}
        </div>
        <div className="min-w-0">
          <p className="eyebrow mb-3">Project workspace</p>
          <h1 className="workspace-title text-2xl [overflow-wrap:anywhere] sm:text-4xl">{video.title}</h1>
          <p className="mt-2 text-sm font-medium text-primary">{video.creatorChannel.name}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {video.channel ? `${video.channel} · ` : ""}
            <span className="tabular-nums">{formatDuration(video.duration)}</span>
          </p>
          {sourceUrl && (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              Open source video <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      </header>

      <PipelineView
        videoId={video.id}
        sourceUrl={sourceUrl}
        initial={initial}
        youtubeConnected={Boolean(youtubeAccount?.channelId)}
        youtubeSchedule={youtubeAccount?.channelId
          ? { channelId: youtubeAccount.channelId, channelTitle: youtubeAccount.channelTitle }
          : null}
        tiktokConnected={tiktokConnected}
        metaDestination={meta.account}
        musicTracks={musicTracks}
        manualDestinations={video.creatorChannel}
      />
    </div>
  );
}
