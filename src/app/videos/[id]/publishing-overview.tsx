"use client";
import { useTransition, type ReactNode } from "react";
import { Pause, Play, Loader2, ArrowDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { VideoPayload } from "@/lib/video-payload";
import { qualityAllowsUpload } from "@/lib/quality";
import { setYoutubeUploadsPaused } from "./actions";
export function PublishingOverview({ videoId, clips, paused, onChanged, onExports, children }: {
  videoId: string; clips: VideoPayload["clips"]; paused: boolean; onChanged: () => Promise<void>; onExports: () => void; children: ReactNode;
}) {
  const [pending, start] = useTransition();
  const youtube = clips.flatMap(clip => clip.youtubeUpload ? [clip.youtubeUpload] : []);
  const awaitingReview = clips.filter(({ youtubeUpload: upload, qualityStatus }) =>
    upload?.status === "pending" && !upload.hasSession && !upload.videoUrl && !qualityAllowsUpload(qualityStatus)).length;
  const rows = (["youtube", "facebook", "instagram"] as const).map(platform => {
    const posts = clips.flatMap(clip => clip.metaPosts.filter(post => post.platform === platform));
    return { platform, total: platform === "youtube" ? youtube.length : posts.length,
      queued: platform === "youtube" ? youtube.filter(p => ["pending", "checking", "uploading"].includes(p.status)).length - awaitingReview : posts.filter(p => !["published", "cancelled"].includes(p.status)).length,
      uploaded: platform === "youtube" ? clips.filter(c => c.youtubeUrl).length : posts.filter(p => p.status === "published").length,
      attention: platform === "youtube" ? youtube.filter(p => p.status === "attention").length : posts.filter(p => p.status === "attention").length };
  }).filter(row => row.total > 0 || row.uploaded > 0);
  return <section className="mt-7 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="publishing-heading">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="eyebrow mb-2">Delivery</p><h2 id="publishing-heading" className="text-lg font-semibold">Publishing queues</h2><p className="mt-2 text-xs leading-relaxed text-muted-foreground">YouTube, Facebook, and Instagram in one place. Pausing stops queue processing; requests already in flight may finish.</p></div><Button type="button" variant="outline" disabled={pending} onClick={() => start(async () => { try { await setYoutubeUploadsPaused(videoId, !paused); await onChanged(); } catch { toast.error("Could not update publishing. Try again."); } })}>{pending ? <Loader2 className="animate-spin" aria-hidden /> : paused ? <Play aria-hidden /> : <Pause aria-hidden />}{paused ? "Resume queues" : "Pause queues"}</Button></div>
    {paused && <p role="status" className="mt-4 rounded-lg bg-warning/10 p-3 text-sm text-warning">Publishing is paused for this project.</p>}
    <div className="mt-5 grid gap-3 sm:grid-cols-3">{rows.map(row => <div key={row.platform} className="rounded-xl border border-border bg-background/40 p-4"><p className="text-sm font-semibold capitalize">{row.platform}</p><div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground"><span><strong className="text-foreground tabular-nums">{row.queued}</strong> in queue</span><span><strong className="text-foreground tabular-nums">{row.uploaded}</strong> {row.platform === "youtube" ? "uploaded" : "published"}</span>{row.platform === "youtube" && awaitingReview > 0 && <span className="text-warning">{awaitingReview} held for quality</span>}{row.attention > 0 && <span className="text-warning">{row.attention} need attention</span>}</div></div>)}</div>
    <Button type="button" variant="ghost" className="mt-3" onClick={onExports}>View export posts <ArrowDown aria-hidden /></Button>
    {youtube.length > 0 && <details className="mt-2 border-t border-border pt-2"><summary className="min-h-11 cursor-pointer py-3 text-xs font-medium text-muted-foreground">YouTube upload details, retries & posting times</summary>{children}</details>}
  </section>;
}
