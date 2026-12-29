"use client";
import Link from "next/link";

import { useCallback, useEffect, useState, useTransition } from "react";
import { Tabs } from "@base-ui/react/tabs";
import {
  AlertTriangle,
  Captions,
  CalendarClock,
  Download as DownloadIcon,
  CheckCircle2,
  ChevronDown,
  FileVideo,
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
import { Card, CardContent } from "@/components/ui/card";
import { ProjectStatus } from "@/components/project-list";
import { cn } from "@/lib/utils";
import { rerenderClip, retryJob, saveProjectRenderStyle, saveReviewClipStyle } from "./actions";
import { ReviewPanel } from "./review-panel";
import { PublishDialog } from "./publish-dialog";
import { TiktokDialog } from "./tiktok-dialog";
import { MetaReels } from "./meta-reels";
import type { MetaDestination } from "@/app/settings/meta-connect";
import { ClipEditDialog } from "./clip-edit-dialog";
import { ManualFinder } from "./manual-finder";
import { YoutubeQueue } from "./youtube-queue";
import { PublishingOverview } from "./publishing-overview";
import { PublishExports } from "./publish-exports";
import type { VideoPayload } from "@/lib/video-payload";
import type { RenderStyle } from "@/lib/generation-settings";
import type { ClipDownloadProgress } from "@/lib/pipeline/download-progress";
import { formatPkt } from "@/lib/schedule";
import { toast } from "sonner";

const STAGES = [
  { key: "ingest", label: "Import", icon: FileVideo },
  { key: "transcript", label: "Captions", icon: Captions },
  { key: "highlights", label: "Find clips", icon: Sparkles },
  { key: "review", label: "Review", icon: ListChecks },
  { key: "export", label: "Download & render", icon: Wand2 },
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
  qualityStatus: string;
  metaPosts: VideoPayload["clips"][number]["metaPosts"];
  hasFile: boolean;
  hasRawFile: boolean;
  downloadProgress: ClipDownloadProgress | null;
  vertical: boolean;
  excerpt: string;
  youtubeUrl: string | null;
  canScheduleYoutube: boolean;
  youtubeUpload: VideoPayload["clips"][number]["youtubeUpload"];
  tiktokUrl: string | null;
  tiktokStatus: string | null;
  tiktokError: string | null;
  tiktokScheduledAt: string | null;
  scheduledAt: string | null;
  scheduled: boolean;
  renderStyle: RenderStyle;
  hasStyleOverride: boolean;
};

type ApiPayload = {
  video: VideoPayload["video"];
  job: JobData | null;
  clipFinder: VideoPayload["clipFinder"];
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

function ClipProgress({ title, label, percent }: { title: string; label: string; percent: number | null }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{label}</span>
        {percent !== null && <span className="tabular-nums">{percent}%</span>}
      </div>
      <div
        role="progressbar"
        aria-label={`${label} ${title}`}
        aria-valuenow={percent ?? undefined}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full rounded-full bg-primary transition-[width] duration-300",
            percent === null && "w-1/3 motion-safe:animate-pulse",
          )}
          style={percent === null ? undefined : { width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function ExportProgress({ clip, failed }: { clip: ClipData; failed: boolean }) {
  const progress = clip.downloadProgress;
  if (progress?.stage === "rendering" || progress?.stage === "finalizing") {
    return (
      <ClipProgress
        title={clip.title}
        label={progress.stage === "rendering" ? "Rendering" : "Finalizing export"}
        percent={progress.stage === "rendering" ? progress.percent : null}
      />
    );
  }
  const status = progress?.stage === "failed" || failed ? "Needs retry" :
    progress?.stage === "waiting-to-render" || (clip.hasRawFile && progress?.stage !== "downloading")
      ? "Queued for rendering"
      : "Waiting for download";
  return <p className="text-sm text-muted-foreground">{status}</p>;
}

function DownloadCard({ clip, failed, onOpenExport }: {
  clip: ClipData;
  failed: boolean;
  onOpenExport: () => void;
}) {
  const progress = clip.downloadProgress;
  const downloading = progress?.stage === "downloading";
  const rendering = progress?.stage === "rendering";
  const finalizing = progress?.stage === "finalizing";
  const percent = downloading || rendering ? progress.percent : null;
  const status = downloading ? "Downloading" :
    rendering ? "Rendering" :
      finalizing ? "Finalizing export" :
        progress?.stage === "failed" || (failed && clip.status !== "done") ? "Needs retry" :
          clip.status === "done" ? "Source downloaded" :
            clip.hasRawFile ? "Downloaded · Waiting to render" : "Queued";

  return (
    <Card className="overflow-hidden gap-0 py-0">
      {clip.hasRawFile && !downloading ? (
        <video
          controls
          playsInline
          preload="none"
          aria-label={`Source segment for ${clip.title}`}
          className="aspect-video w-full bg-black"
          src={`/api/clips/${clip.id}/raw`}
        />
      ) : (
        <div className="flex aspect-video w-full items-center justify-center bg-muted text-muted-foreground">
          <FileVideo className="size-8" aria-hidden />
        </div>
      )}
      <CardContent className="space-y-2 p-4">
        <p className="font-medium leading-snug">{clip.title}</p>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {clip.hasRawFile && !downloading && "Source preview · "}
            {fmt(clip.start)} – {fmt(clip.end)}
          </span>
          {clip.hasRawFile && !downloading && (
            <a className="font-medium text-primary hover:underline" href={`/api/clips/${clip.id}/raw?download`}>
              Download source
            </a>
          )}
        </div>
        {downloading || rendering || finalizing ? (
          <ClipProgress title={clip.title} label={status} percent={percent} />
        ) : (
          <p className="text-sm text-muted-foreground">{status}</p>
        )}
        {clip.status === "done" && clip.vertical && clip.hasFile && (
          <Button type="button" variant="secondary" size="sm" onClick={onOpenExport}>
            Open export
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function PipelineView({
  videoId,
  sourceUrl,
  initial,
  youtubeConnected,
  youtubeSchedule,
  tiktokConnected,
  metaDestination,
  musicTracks,
  manualDestinations,
}: {
  videoId: string;
  sourceUrl: string | null;
  initial: ApiPayload;
  youtubeConnected: boolean;
  youtubeSchedule: { channelId: string; channelTitle: string | null } | null;
  tiktokConnected: boolean;
  metaDestination: MetaDestination | null;
  musicTracks: string[];
  manualDestinations: { instagramUrl: string | null; facebookUrl: string | null };
}) {
  const [data, setData] = useState<ApiPayload>(initial);
  const [retrying, startRetry] = useTransition();
  const [publishClip, setPublishClip] = useState<ClipData | null>(null);
  const [tiktokClip, setTiktokClip] = useState<ClipData | null>(null);
  const [editClip, setEditClip] = useState<ClipData | null>(null);
  const [editProjectStyle, setEditProjectStyle] = useState(false);
  const [mediaTab, setMediaTab] = useState<"downloads" | "exports" | null>(null);
  const active = data.job?.status === "queued" || data.job?.status === "running";
  const metaPending = data.clips.some((clip) => clip.metaPosts.some((post) => ["queued", "initializing", "uploading", "processing", "publishing"].includes(post.status)));
  const youtubePending = !data.video.publishingPaused && data.clips.some((clip) =>
    ["pending", "uploading", "checking"].includes(clip.youtubeUpload?.status ?? ""));
  const tiktokPending = data.clips.some((clip) =>
    clip.tiktokStatus === "scheduled" || (tiktokConnected && ["submitting", "submitted", "processing"].includes(clip.tiktokStatus ?? "")),
  );

  const refresh = useCallback(async (checkTiktok = false) => {
    try {
      const res = await fetch(`/api/videos/${videoId}${checkTiktok ? "?tiktok=refresh" : ""}`, { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } catch {
      // transient — next poll will retry
    }
  }, [videoId]);

  useEffect(() => {
    if (!active && !youtubePending && !metaPending) return;
    const timer = setInterval(refresh, active ? 2000 : 5000);
    return () => clearInterval(timer);
  }, [active, youtubePending, metaPending, refresh]);

  useEffect(() => {
    if (!tiktokPending) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      await refresh(true);
      if (!stopped) timer = setTimeout(poll, 15_000);
    }
    timer = setTimeout(poll, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [tiktokPending, refresh]);

  const stats = data.video.sourceType === "stats";
  const job = data.job;
  const currentStage = ["finalize", "download", "render"].includes(job?.stage ?? "")
    ? "export"
    : job?.stage === "manual" ? "highlights" : job?.stage;
  const stageIndex = STAGES.findIndex((stage) => stage.key === currentStage);
  const progress = Math.round((job?.progress ?? 0) * 100);
  const reviewClips = data.clips.filter(
    (c) => ["suggested", "approved", "rejected"].includes(c.status) && !c.vertical,
  );
  const doneClips = data.clips.filter(
    (c) => c.hasFile && c.vertical && !["suggested", "rejected"].includes(c.status),
  );
  const exportClips = currentStage === "export"
    ? data.clips.filter((clip) => ["approved", "rendering", "done", "failed"].includes(clip.status))
    : doneClips;
  const downloadClips = data.clips.filter((clip) =>
    currentStage === "export"
      ? ["approved", "rendering", "done", "failed"].includes(clip.status)
      : clip.hasRawFile,
  );
  const lastLog = job?.logs[job.logs.length - 1];
  const editSource = editClip && sourceUrl ? new URL(sourceUrl) : null;
  if (editSource && editClip) editSource.searchParams.set("t", `${Math.floor(editClip.start)}s`);

  function onRetry() {
    startRetry(async () => {
      await retryJob(videoId);
      await refresh();
    });
  }

  async function cancelTiktokSchedule(clipId: string) {
    try {
      const response = await fetch(`/api/clips/${clipId}/tiktok`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).error || "Could not cancel the TikTok schedule.");
      toast.success("TikTok schedule canceled.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not cancel the TikTok schedule.");
    }
    await refresh();
  }

  return (
    <>
      {!stats && <section aria-labelledby="pipeline-heading" className="mt-7 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="pipeline-heading" className="text-lg font-semibold tracking-tight">Project progress</h2>
              <ProjectStatus status={data.video.status} />
            </div>
            <p className="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]" aria-live="polite">
              {job?.status === "failed"
                ? "The job stopped. Retry to resume the current stage."
                : job?.status === "queued"
                  ? "Queued and waiting for the worker."
                  : job?.stage === "manual" && job?.status === "awaiting"
                    ? "Captions are ready. Copy the prompt below to find clips."
                    : job?.status === "awaiting"
                      ? "Review the suggestions and choose what to render."
                      : job?.status === "done"
                        ? lastLog?.message ?? "Your rendered clips are ready below."
                        : lastLog?.message ?? "Waiting for the worker…"}
            </p>
          </div>
          {job?.status === "failed" && (
            <Button variant="secondary" className="min-h-11 px-4" onClick={onRetry} disabled={retrying}>
              {retrying ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
              Retry
            </Button>
          )}
        </div>
        {job?.status === "failed" && job.error && (
          <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p className="min-w-0 [overflow-wrap:anywhere]">{job.error}</p>
          </div>
        )}

        <ol aria-label="Processing stages" className="mt-5 grid grid-cols-2 gap-2 min-[360px]:grid-cols-3 xl:grid-cols-5">
          {STAGES.map((stage, i) => {
            const isCurrent = i === stageIndex;
            const completed = job?.status === "done" || stageIndex > i;
            const failed = isCurrent && job?.status === "failed";
            const waiting = isCurrent && job?.status === "awaiting";
            const running = isCurrent && job?.status === "running";
            const Icon = failed ? AlertTriangle : completed ? CheckCircle2 : running ? Loader2 : stage.icon;
            return (
              <li
                key={stage.key}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-lg border border-transparent bg-background/45 px-2.5 py-2 text-xs font-medium text-muted-foreground sm:text-sm",
                  completed && "text-success",
                  isCurrent && "border-primary/25 bg-primary/10 text-primary",
                  waiting && "border-warning/25 bg-warning/10 text-warning",
                  failed && "border-destructive/25 bg-destructive/10 text-destructive",
                )}
              >
                <Icon className={cn("size-4 shrink-0", running && "animate-spin")} aria-hidden />
                <span>{stage.label}<span className="sr-only">{completed ? " complete" : failed ? " failed" : ""}</span></span>
              </li>
            );
          })}
        </ol>

        {job?.status === "running" && (
          <div className="mt-4 flex items-center gap-3">
            <div role="progressbar" aria-label="Current stage progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${progress}%` }} />
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">{progress}%</span>
          </div>
        )}

        {job && job.logs.length > 0 && (
          <details className="group mt-4 border-t border-border pt-2">
            <summary className="flex min-h-10 w-fit cursor-pointer list-none items-center gap-2 rounded-md text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
              Recent activity
            </summary>
            <ul className="space-y-2 pb-1 text-sm text-muted-foreground">
              {job.logs.slice(-12).reverse().map((log, index) => (
                <li key={`${log.ts}-${index}`} className="[overflow-wrap:anywhere]">{log.message}</li>
              ))}
            </ul>
          </details>
        )}
      </section>}

      {data.job?.stage === "manual" &&
        data.job?.status === "awaiting" &&
        data.clipFinder && (
          <ManualFinder
            videoId={videoId}
            clipFinder={data.clipFinder}
            onLoaded={refresh}
          />
        )}

      {reviewClips.length > 0 && !active && (
        <ReviewPanel
          videoId={videoId}
          sourceUrl={sourceUrl}
          clips={reviewClips}
          onChanged={refresh}
          onEditProjectStyle={() => setEditProjectStyle(true)}
          onEditStyle={(id) => setEditClip(reviewClips.find((clip) => clip.id === id) ?? null)}
        />
      )}
      {(data.video.autopilot || data.clips.some(clip => clip.youtubeUpload || clip.youtubeUrl || clip.metaPosts.length)) && (
        <PublishingOverview videoId={videoId} clips={data.clips} paused={data.video.publishingPaused} onChanged={refresh}
          onExports={() => { setMediaTab("exports"); requestAnimationFrame(() => document.getElementById("exports-heading")?.scrollIntoView({block: "start"})); }}>
          <YoutubeQueue videoId={videoId} clips={data.clips} paused={data.video.publishingPaused} onChanged={refresh} />
        </PublishingOverview>
      )}

      {(downloadClips.length > 0 || doneClips.length > 0) && (
        <Tabs.Root
          className="mt-8"
          value={mediaTab ?? (currentStage === "export" && downloadClips.length > 0 ? "downloads" : "exports")}
          onValueChange={(value) => setMediaTab(value as "downloads" | "exports")}
        >
          <Tabs.List className="section-tabs" aria-label="Clip files">
            {!stats && <Tabs.Tab value="downloads" className="section-tab data-active:bg-secondary data-active:text-foreground">
              Downloads
            </Tabs.Tab>}
            <Tabs.Tab value="exports" className="section-tab data-active:bg-secondary data-active:text-foreground">
              Exports {doneClips.length > 0 && <span className="ml-1 tabular-nums">{doneClips.length}</span>}
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="downloads">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {downloadClips.map((clip) => (
                <DownloadCard
                  key={clip.id}
                  clip={clip}
                  failed={job?.status === "failed"}
                  onOpenExport={() => {
                    setMediaTab("exports");
                    requestAnimationFrame(() => {
                      const player = document.getElementById(`export-${clip.id}`);
                      player?.focus({ preventScroll: true });
                      player?.scrollIntoView({ block: "nearest" });
                    });
                  }}
                />
              ))}
            </div>
            {downloadClips.length === 0 && <p className="text-sm text-muted-foreground">No source segments to show.</p>}
          </Tabs.Panel>
          <Tabs.Panel value="exports">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 id="exports-heading" className="settings-anchor text-xl font-semibold tracking-tight">Exports</h2>
              <span className="text-sm text-muted-foreground">{doneClips.length} ready</span>
              <PublishExports videoId={videoId} clipIds={doneClips.map(clip => clip.id)} onChanged={refresh} />
            </div>
            {doneClips.length > 0 && (manualDestinations.instagramUrl || manualDestinations.facebookUrl) && (
              <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <span>Download an export to publish manually on</span>
                {manualDestinations.instagramUrl && <a className="inline-flex min-h-11 items-center gap-1.5 text-primary hover:underline" href={manualDestinations.instagramUrl} target="_blank" rel="noreferrer">Instagram <ExternalLink className="size-3.5" aria-hidden /></a>}
                {manualDestinations.facebookUrl && <a className="inline-flex min-h-11 items-center gap-1.5 text-primary hover:underline" href={manualDestinations.facebookUrl} target="_blank" rel="noreferrer">Facebook <ExternalLink className="size-3.5" aria-hidden /></a>}
              </div>
            )}
            {exportClips.length === 0 && <p className="text-sm text-muted-foreground">Finished clips will appear here as they become available.</p>}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {exportClips.map((clip) => {
                if (!clip.vertical || !clip.hasFile) {
                  return (
                    <Card key={clip.id} className="gap-0 overflow-hidden py-0">
                      <div className="flex aspect-[9/16] items-center justify-center bg-muted text-muted-foreground">
                        <FileVideo className="size-8" aria-hidden />
                      </div>
                      <CardContent className="space-y-2 p-4">
                        <p className="font-medium leading-snug">{clip.title}</p>
                        <ExportProgress clip={clip} failed={job?.status === "failed"} />
                      </CardContent>
                    </Card>
                  );
                }
                return (
                  <Card key={clip.id} className="overflow-hidden py-0 gap-0">
                    <video
                      id={`export-${clip.id}`}
                      key={clip.status}
                      tabIndex={0}
                      controls
                      playsInline
                      aria-label={clip.title}
                      preload="metadata"
                      className="aspect-[9/16] w-full bg-black"
                      src={`/api/clips/${clip.id}/file`}
                    />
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
                      {currentStage === "export" && clip.status !== "done" && (
                        <div className="mt-3">
                          <ExportProgress clip={clip} failed={job?.status === "failed"} />
                        </div>
                      )}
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
                      <div className="mt-4 flex gap-2">
                        <a
                          href={`/api/clips/${clip.id}/file?download`}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-secondary text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80"
                        >
                          <DownloadIcon className="size-4" aria-hidden />
                          Download
                        </a>
                        {!stats && clip.status === "done" && (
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
                      <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
                        {youtubeConnected && <span className="rounded-md border border-border px-2 py-1">YouTube · {clip.youtubeUrl ? "Uploaded" : clip.youtubeUpload ? clip.youtubeUpload.status : "Not queued"}</span>}
                        {(["facebook", "instagram"] as const).filter(platform => platform === "facebook" ? metaDestination?.pageId : metaDestination?.instagramId).map(platform => <span key={platform} className="rounded-md border border-border px-2 py-1 capitalize">{platform} · {clip.metaPosts.find(post => post.platform === platform)?.status ?? "Not queued"}</span>)}
                        {!["passed", "approved"].includes(clip.qualityStatus) && <Link href="/review" className="inline-flex min-h-6 items-center rounded-md bg-warning/10 px-2 py-1 text-warning hover:underline">Needs quality review</Link>}
                      </div>
                      <PublishExports single videoId={videoId} clipIds={[clip.id]} onChanged={refresh} />
                      <details className="mt-3 rounded-xl border border-border p-3">
                        <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-xs font-medium text-muted-foreground">Platform status & custom publishing<span className="text-primary">{clip.metaPosts.filter(p => p.status === "published").length + (clip.youtubeUrl ? 1 : 0)} published</span></summary>
                        <div className="mt-2 space-y-2">
                      {clip.scheduled && clip.scheduledAt && (
                        <p className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-info/40 bg-info/10 py-2 text-xs font-medium text-info">
                          <CalendarClock className="size-3.5" aria-hidden />
                          Scheduled · {formatPkt(new Date(clip.scheduledAt).getTime())}
                        </p>
                      )}
                      {clip.youtubeUrl ? (
                          <a
                            href={clip.youtubeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-success/40 bg-success/10 text-sm font-medium text-success transition-colors hover:bg-success/20"
                          >
                            <ExternalLink className="size-4" aria-hidden />
                            View on YouTube
                          </a>
                        ) : clip.youtubeUpload ? (
                          <a
                            href="#youtube-queue"
                            className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-border px-2 py-1 text-center text-sm font-medium text-muted-foreground hover:bg-muted"
                          >
                            <CalendarClock className="size-4 shrink-0" aria-hidden />
                            {clip.youtubeUpload.status === "pending" && clip.youtubeUpload.slot
                              ? `Queued · ${formatPkt(Date.parse(clip.youtubeUpload.slot))}`
                              : "View YouTube queue"}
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
                        ) : null}
                      {clip.tiktokUrl ? (
                          <a
                            href={clip.tiktokUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-success/40 bg-success/10 text-sm font-medium text-success transition-colors hover:bg-success/20"
                          >
                            <ExternalLink className="size-4" aria-hidden />
                            View on TikTok
                          </a>
                        ) : clip.tiktokStatus === "published" ? (
                          <p className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-success/40 bg-success/10 text-sm font-medium text-success">
                            <Music2 className="size-4" aria-hidden />
                            Published on TikTok
                          </p>
                        ) : clip.tiktokStatus === "scheduled" && clip.tiktokScheduledAt ? (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-info/40 bg-info/10 p-2 text-sm">
                            <p className="font-medium text-info">TikTok upload · {formatPkt(Date.parse(clip.tiktokScheduledAt))}</p>
                            <Button type="button" variant="ghost" className="min-h-11" onClick={() => void cancelTiktokSchedule(clip.id)}>
                              Cancel schedule
                            </Button>
                          </div>
                        ) : clip.tiktokStatus === "submitting" || clip.tiktokStatus === "submitted" ||
                          clip.tiktokStatus === "processing" ? (
                          <div className="mt-2 rounded-lg border border-info/40 bg-info/10 px-3 py-2 text-center text-sm">
                            <p className="font-medium text-info" role="status">
                              {clip.tiktokStatus === "submitting" ? "Submitting to TikTok…" :
                                clip.tiktokStatus === "submitted" ? "Submitted to TikTok" : "Processing on TikTok…"}
                            </p>
                            {(clip.tiktokError || !tiktokConnected) && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                {clip.tiktokError || "Reconnect TikTok in Settings to check the latest status."}
                              </p>
                            )}
                          </div>
                        ) : tiktokConnected ? (
                          <div className="mt-2">
                            {clip.tiktokStatus === "failed" && (
                              <p className="mb-2 text-sm text-destructive">
                                {clip.tiktokError || "TikTok couldn’t publish this clip."}
                              </p>
                            )}
                            <Button variant="outline" className="w-full" onClick={() => setTiktokClip(clip)}>
                              <Music2 className="size-4" aria-hidden />
                              {clip.tiktokStatus === "failed" ? "Retry TikTok post" : "Post to TikTok"}
                            </Button>
                          </div>
                        ) : null}
                      <MetaReels clipId={clip.id} caption={[clip.title, clip.hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n")}
                        destination={metaDestination} posts={clip.metaPosts} onChanged={refresh} />
                        </div>
                      </details>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </Tabs.Panel>
        </Tabs.Root>
      )}

      {publishClip && youtubeSchedule && (
        <PublishDialog
          key={publishClip.id}
          clipId={publishClip.id}
          destination={youtubeSchedule}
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
          key={tiktokClip.id}
          clipId={tiktokClip.id}
          defaultCaption={[
            tiktokClip.title,
            tiktokClip.hashtags.map((h) => `#${h}`).join(" "),
          ]
            .filter(Boolean)
            .join(" ")}
          open={Boolean(tiktokClip)}
          onOpenChange={(o) => !o && setTiktokClip(null)}
          onChanged={refresh}
        />
      )}

      {editClip && (
        <ClipEditDialog
          key={editClip.id}
          mode={editClip.vertical ? "export" : "review"}
          clipTitle={editClip.title}
          clipId={editClip.id}
          clipDuration={editClip.end - editClip.start}
          initial={editClip.renderStyle}
          projectStyle={data.video.renderStyle}
          sourcePreview={editClip.hasRawFile ? `/api/clips/${editClip.id}/raw` : undefined}
          sourceUrl={editSource?.href}
          musicTracks={musicTracks}
          open={Boolean(editClip)}
          onOpenChange={(o) => !o && setEditClip(null)}
          onDone={refresh}
          onSave={(style) => editClip.vertical ? rerenderClip(editClip.id, style) : saveReviewClipStyle(editClip.id, style)}
        />
      )}
      {editProjectStyle && (
        <ClipEditDialog
          mode="project"
          clipTitle="Project style"
          initial={data.video.renderStyle}
          musicTracks={musicTracks}
          open
          onOpenChange={setEditProjectStyle}
          onDone={refresh}
          onSave={(style) => saveProjectRenderStyle(videoId, style ?? data.video.renderStyle)}
        />
      )}
    </>
  );
}
