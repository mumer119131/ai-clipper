import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/ytdlp";
import { Badge } from "@/components/ui/badge";
import { FolderOpen } from "lucide-react";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  processing: "bg-info/15 text-info",
  review: "bg-warning/15 text-warning",
  ready: "bg-success/15 text-success",
  failed: "bg-destructive/15 text-destructive",
  pending: "bg-muted text-muted-foreground",
};

export default async function LibraryPage() {
  const videos = await db.video.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { clips: true } } },
  });

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 md:px-8 md:py-12">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Library</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every video you&apos;ve processed and the clips generated from it.
        </p>
      </header>

      {videos.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-muted">
            <FolderOpen className="size-5 text-muted-foreground" aria-hidden />
          </span>
          <div>
            <p className="font-medium">Nothing here yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Paste a YouTube URL on the home page to generate your first clips.
            </p>
          </div>
          <Link href="/" className="mt-2 text-sm font-medium text-primary hover:underline">
            Create clips →
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {videos.map((video) => (
            <li key={video.id}>
              <Link
                href={`/videos/${video.id}`}
                className="flex items-center gap-4 rounded-xl border border-border bg-card/60 p-4 shadow-soft transition-colors hover:bg-card"
              >
                {video.thumbnail && (
                  <div className="relative hidden aspect-video w-36 shrink-0 overflow-hidden rounded-lg sm:block">
                    <Image
                      src={video.thumbnail}
                      alt=""
                      fill
                      sizes="144px"
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 font-medium">{video.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {video.channel ? `${video.channel} · ` : ""}
                    <span className="tabular-nums">{formatDuration(video.duration)}</span>
                    {" · "}
                    {video._count.clips} clip{video._count.clips === 1 ? "" : "s"}
                  </p>
                </div>
                <Badge className={STATUS_STYLES[video.status] ?? STATUS_STYLES.pending}>
                  {video.status}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
