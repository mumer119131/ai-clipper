"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  AlertTriangle,
  Captions,
  CalendarClock,
  Download as DownloadIcon,
  CheckCircle2,
  CircleDashed,
  Download,
  FileVideo,
  Flame,
  ListChecks,
  Loader2,
  RefreshCw,
  RotateCcw,
  MonitorPlay,
  Music2,
  ExternalLink,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { rerenderClip, retryJob } from "./actions";
import { ReviewPanel } from "./review-panel";
import { PublishDialog } from "./publish-dialog";
import { TiktokDialog } from "./tiktok-dialog";
import { ClipEditDialog } from "./clip-edit-dialog";
import { ManualFinder } from "./manual-finder";
import type { RenderStyle } from "@/lib/generation-settings";
import { formatPkt } from "@/lib/schedule";
import { toast } from "sonner";

const STAGES = [
  { key: "ingest", label: "Ingest", icon: FileVideo, description: "Reading video metadata" },
  { key: "transcript", label: "Transcript", icon: Captions, description: "Fetching captions" },
  { key: "highlights", label: "Find clips", icon: Sparkles, description: "Finding clip-worthy moments" },
  { key: "review", label: "Your review", icon: ListChecks, description: "Approve, trim, or reject the suggestions" },
  { key: "download", label: "Download", icon: Download, description: "Grabbing the approved segments" },
  { key: "render", label: "Render", icon: Wand2, description: "Vertical crop, captions, music & effects" },
];

type JobData = {
  id: string;
  stage: string;
  status: string;
  progress: number;
  error: string | null;
  logs: { ts: number; stage: string; message: string }[];
};

type ClipData = {
  id: string;
  title: string;
  hook: string | null;
  reason: string | null;
  category: string | null;
  score: number;
  hashtags: string[];
  start: number;
  end: number;
  status: string;
  hasFile: boolean;
  vertical: boolean;
  excerpt: string;
  youtubeUrl: string | null;
  tiktokUrl: string | null;
  tiktokPosted: boolean;
  scheduledAt: string | null;
  renderStyle: RenderStyle;
};

type ClipFinderData = {
  title: string;
  lines: string[];
  minLength: number;
  maxLength: number;
  clipCount: number | "auto";
};

type ApiPayload = {
  video: { status: string };
  job: JobData | null;
  clipFinder: ClipFinderData | null;
  clips: ClipData[];
};

function fmt(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

const CATEGORY_COLORS: Record<string, string> = {
  funny: "bg-warning/15 text-warning",
  emotional: "bg-primary/15 text-primary",
  insightful: "bg-info/15 text-info",
  controversial: "bg-destructive/15 text-destructive",
  surprising: "bg-success/15 text-success",
};

export function PipelineView({
  videoId,
  initial,
  youtubeConnected,
  tiktokConnected,
  musicTracks,
}: {
  videoId: string;
  initial: ApiPayload;
  youtubeConnected: boolean;
  tiktokConnected: boolean;
  musicTracks: string[];
}) {
  const [data, setData] = useState<ApiPayload>(initial);
  const [retrying, startRetry] = useTransition();
  const [publishClip, setPublishClip] = useState<ClipData | null>(null);
  const [tiktokClip, setTiktokClip] = useState<ClipData | null>(null);
  const [editClip, setEditClip] = useState<ClipData | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const active = data.job?.status === "queued" || data.job?.status === "running";

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/videos/${videoId}`, { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } catch {
      // transient — next poll will retry
    }
  }, [videoId]);

  useEffect(() => {
    if (!active) return;
    timer.current = setInterval(refresh, 2000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [active, refresh]);

  const job = data.job;
  const stageIndex = job
    ? job.stage === "manual"
      ? STAGES.findIndex((s) => s.key === "highlights")
      : STAGES.findIndex((s) => s.key === job.stage)
    : -1;
  const jobBusy = job?.status === "running" || job?.status === "queued";
  const reviewClips = data.clips.filter(
    (c) => ["suggested", "approved", "rejected"].includes(c.status) && !c.vertical,
  );
  const playerClips = data.clips.filter(
    (c) => c.hasFile && !["suggested", "rejected"].includes(c.status),
  );
  const doneClips = playerClips.filter((c) => c.vertical);
  const lastLog = job?.logs[job.logs.length - 1];

  function onRetry() {
    startRetry(async () => {
      await retryJob(videoId);
      await refresh();
    });
  }

  return (
    <>
      <Card className="mt-8">
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Pipeline</CardTitle>
            <CardDescription aria-live="polite">
              {job?.status === "failed"
                ? "Something went wrong."
                : job?.stage === "manual" && job?.status === "awaiting"
                  ? "Transcript's ready — find clips with your own AI below."
                  : job?.status === "awaiting"
                    ? "Review the suggestions below, then hit Render."
                    : job?.status === "done"
                      ? "Finished — clips are below."
                      : lastLog?.message ?? "Waiting for the worker to pick this up…"}
            </CardDescription>
          </div>
          {job?.status === "failed" && (
            <Button size="sm" variant="secondary" onClick={onRetry} disabled={retrying}>
              {retrying ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <RotateCcw className="size-4" aria-hidden />
              )}
              Retry
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {job?.status === "failed" && job.error && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <p className="text-destructive-foreground/90">{job.error}</p>
            </div>
          )}

          <ol className="flex flex-col gap-1">
            {STAGES.map((stage, i) => {
              const Icon = stage.icon;
              const isDone =
                job?.status === "done" ? i < STAGES.length : stageIndex > i;
              const isActive = i === stageIndex && job?.status === "running";
              const isAwaiting = i === stageIndex && job?.status === "awaiting";
              const isFailedHere = i === stageIndex && job?.status === "failed";
              return (
                <li key={stage.key} className="flex items-center gap-4 rounded-lg px-3 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted/50">
                    {isFailedHere ? (
                      <AlertTriangle className="size-4.5 text-destructive" aria-hidden />
                    ) : isAwaiting ? (
                      <ListChecks className="size-4.5 animate-pulse text-warning" aria-hidden />
                    ) : isDone ? (
                      <CheckCircle2 className="size-4.5 text-success" aria-hidden />
                    ) : isActive ? (
                      <Loader2 className="size-4.5 animate-spin text-primary" aria-hidden />
                    ) : (
                      <CircleDashed className="size-4.5 text-muted-foreground" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${isActive ? "text-primary" : isAwaiting ? "text-warning" : ""}`}
                    >
                      {stage.label}
                    </p>
                    <p className="text-xs text-muted-foreground">{stage.description}</p>
                    {isActive && (
                      <div
                        className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-valuenow={Math.round((job?.progress ?? 0) * 100)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full rounded-full bg-primary transition-[width] duration-500"
                          style={{ width: `${Math.max(4, (job?.progress ?? 0) * 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>

      {data.job?.stage === "manual" &&
        data.job?.status === "awaiting" &&
        data.clipFinder && (
          <ManualFinder
            videoId={videoId}
            clipFinder={data.clipFinder}
            onLoaded={refresh}
          />
        )}

      {reviewClips.length > 0 && !jobBusy && (
        <ReviewPanel videoId={videoId} clips={reviewClips} onChanged={refresh} />
      )}

      {playerClips.length > 0 && (
        <section className="mt-8" aria-label="Generated clips">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
            <Flame className="size-5 text-primary" aria-hidden />
            Clips ({doneClips.length}/{playerClips.length} ready)
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {playerClips.map((clip) => (
              <Card key={clip.id} className="overflow-hidden py-0 gap-0">
                {clip.hasFile ? (
                  <video
                    controls
                    preload="metadata"
                    className={`w-full bg-black ${clip.vertical ? "aspect-[9/16]" : "aspect-video"}`}
                    src={`/api/clips/${clip.id}/file`}
                  />
                ) : (
                  <div className="flex aspect-video w-full items-center justify-center bg-muted/40">
                    <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
                  </div>
                )}
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium leading-snug">{clip.title}</p>
                    <Badge className="shrink-0 bg-primary/15 text-primary tabular-nums">
                      {Math.round(clip.score)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                    {fmt(clip.start)} – {fmt(clip.end)} · {Math.round(clip.end - clip.start)}s
                  </p>
                  {clip.reason && (
                    <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{clip.reason}</p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {clip.category && (
                      <Badge className={CATEGORY_COLORS[clip.category] ?? "bg-muted text-muted-foreground"}>
                        {clip.category}
                      </Badge>
                    )}
                    {clip.hashtags.slice(0, 4).map((tag) => (
                      <span key={tag} className="text-xs text-info">
                        #{tag}
                      </span>
                    ))}
                  </div>
                  {clip.hasFile && (
                    <div className="mt-4 flex gap-2">
                      <a
                        href={`/api/clips/${clip.id}/file?download`}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-secondary text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80"
                      >
                        <DownloadIcon className="size-4" aria-hidden />
                        Download{clip.vertical ? "" : " (raw cut)"}
                      </a>
                      {clip.vertical && !jobBusy && (
                        <>
                          <button
                            type="button"
                            title="Edit this clip's caption / crop / watermark & re-render"
                            onClick={() => setEditClip(clip)}
                            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            <SlidersHorizontal className="size-4" aria-hidden />
                            Edit
                          </button>
                          <button
                            type="button"
                            title="Re-render this clip"
                            onClick={() => {
                              void rerenderClip(clip.id).then((result) => {
                                if (result.ok) toast.success(result.message);
                                else toast.error(result.message);
                                void refresh();
                              });
                            }}
                            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            <RefreshCw className="size-4" aria-hidden />
                            <span className="sr-only">Re-render</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {clip.scheduledAt && new Date(clip.scheduledAt).getTime() > Date.now() && (
                    <p className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-info/40 bg-info/10 py-2 text-xs font-medium text-info">
                      <CalendarClock className="size-3.5" aria-hidden />
                      Scheduled · {formatPkt(new Date(clip.scheduledAt).getTime())}
                    </p>
                  )}
                  {clip.vertical && clip.hasFile && (
                    clip.youtubeUrl ? (
                      <a
                        href={clip.youtubeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-success/40 bg-success/10 text-sm font-medium text-success transition-colors hover:bg-success/20"
                      >
                        <ExternalLink className="size-4" aria-hidden />
                        View on YouTube
                      </a>
                    ) : youtubeConnected ? (
                      <button
                        type="button"
                        onClick={() => setPublishClip(clip)}
                        className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                      >
                        <MonitorPlay className="size-4" aria-hidden />
                        Publish to YouTube
                      </button>
                    ) : null
                  )}
                  {clip.vertical && clip.hasFile && (
                    clip.tiktokUrl ? (
                      <a
                        href={clip.tiktokUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-success/40 bg-success/10 text-sm font-medium text-success transition-colors hover:bg-success/20"
                      >
                        <ExternalLink className="size-4" aria-hidden />
                        View on TikTok
                      </a>
                    ) : clip.tiktokPosted ? (
                      <p className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-success/40 bg-success/10 text-sm font-medium text-success">
                        <Music2 className="size-4" aria-hidden />
                        Posted to TikTok (private)
                      </p>
                    ) : tiktokConnected ? (
                      <button
                        type="button"
                        onClick={() => setTiktokClip(clip)}
                        className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-border text-sm font-medium transition-colors hover:bg-muted"
                      >
                        <Music2 className="size-4" aria-hidden />
                        Post to TikTok
                      </button>
                    ) : null
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {publishClip && (
        <PublishDialog
          clipId={publishClip.id}
          defaultTitle={publishClip.title}
          defaultDescription={[
            publishClip.hook,
            publishClip.hashtags.map((h) => `#${h}`).join(" "),
          ]
            .filter(Boolean)
            .join("\n\n")}
          open={Boolean(publishClip)}
          onOpenChange={(o) => !o && setPublishClip(null)}
          onPublished={refresh}
        />
      )}

      {tiktokClip && (
        <TiktokDialog
          clipId={tiktokClip.id}
          defaultCaption={[
            tiktokClip.title,
            tiktokClip.hashtags.map((h) => `#${h}`).join(" "),
          ]
            .filter(Boolean)
            .join(" ")}
          open={Boolean(tiktokClip)}
          onOpenChange={(o) => !o && setTiktokClip(null)}
          onPosted={refresh}
        />
      )}

      {editClip && (
        <ClipEditDialog
          clipId={editClip.id}
          clipTitle={editClip.title}
          initial={editClip.renderStyle}
          musicTracks={musicTracks}
          open={Boolean(editClip)}
          onOpenChange={(o) => !o && setEditClip(null)}
          onDone={refresh}
        />
      )}
    </>
  );
}
