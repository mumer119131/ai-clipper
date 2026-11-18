"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, CheckCheck, Clapperboard, ExternalLink, Loader2, Scissors, SlidersHorizontal, TriangleAlert, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { approveAllClips, renderApprovedClips, setClipApproval } from "./actions";
import { TrimDialog } from "./trim-dialog";

// Above this many clips, warn that finalize will hammer the CPU for a while.
const HEAVY_RENDER_COUNT = 10;

export type ReviewClip = {
  id: string;
  title: string;
  hook: string | null;
  reason: string | null;
  category: string | null;
  score: number;
  start: number;
  end: number;
  status: string;
  excerpt: string;
  hasStyleOverride: boolean;
};

const CATEGORY_COLORS: Record<string, string> = {
  funny: "bg-warning/15 text-warning",
  emotional: "bg-primary/15 text-primary",
  insightful: "bg-info/15 text-info",
  controversial: "bg-destructive/15 text-destructive",
  surprising: "bg-success/15 text-success",
};

const reviewFilters = [
  { value: "all", label: "All" },
  { value: "suggested", label: "To review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
] as const;

function fmt(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ReviewPanel({
  videoId,
  sourceUrl,
  clips,
  onChanged,
  onEditStyle,
  onEditProjectStyle,
}: {
  videoId: string;
  sourceUrl: string | null;
  clips: ReviewClip[];
  onChanged: () => void;
  onEditStyle: (clipId: string) => void;
  onEditProjectStyle: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [trimClip, setTrimClip] = useState<ReviewClip | null>(null);
  const [confirmRender, setConfirmRender] = useState(false);
  const [filter, setFilter] = useState<(typeof reviewFilters)[number]["value"]>("all");

  const approvedClips = clips.filter((c) => c.status === "approved");
  const approved = approvedClips.length;
  const approvedSeconds = approvedClips.reduce((sum, c) => sum + (c.end - c.start), 0);
  const heavy = approved >= HEAVY_RENDER_COUNT;
  const visible = filter === "all" ? clips : clips.filter((clip) => clip.status === filter);
  const remaining = clips.filter((clip) => clip.status === "suggested").length;

  function toggle(clip: ReviewClip, approve: boolean) {
    startTransition(async () => {
      await setClipApproval(clip.id, approve);
      onChanged();
    });
  }

  function onApproveAll() {
    startTransition(async () => {
      await approveAllClips(videoId);
      onChanged();
    });
  }

  function onRender() {
    setConfirmRender(false);
    startTransition(async () => {
      const result = await renderApprovedClips(videoId);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      onChanged();
    });
  }

  return (
    <section className="mt-8" aria-labelledby="review-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="review-heading" className="text-xl font-semibold tracking-tight">Review suggestions</h2>
          <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
            {approved} approved · {remaining} to review
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" className="min-h-11 px-3" onClick={onEditProjectStyle} disabled={pending}>
            <SlidersHorizontal className="size-4" aria-hidden />
            Project style
          </Button>
          <Button
            variant="outline"
            className="min-h-11 px-3"
            onClick={onApproveAll}
            disabled={pending || remaining === 0}
          >
            <CheckCheck className="size-4" aria-hidden />
            Approve remaining
          </Button>
          <Button
            className="min-h-11 px-3"
            onClick={() => setConfirmRender(true)}
            disabled={pending || approved === 0}
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Clapperboard className="size-4" aria-hidden />
            )}
            Render {approved > 0 ? `${approved} clip${approved === 1 ? "" : "s"}` : "clips"}
          </Button>
        </div>
      </div>

      <div role="group" aria-label="Filter clip suggestions" className="mb-4 flex flex-wrap gap-2">
        {reviewFilters.map((option) => (
          <Button
            key={option.value}
            variant={filter === option.value ? "secondary" : "ghost"}
            aria-pressed={filter === option.value}
            className="min-h-11 px-3 text-sm"
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>

      {visible.length === 0 && (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">No clips in this view.</p>
      )}
      <div className="flex flex-col gap-3">
        {visible.map((clip) => {
          const isApproved = clip.status === "approved";
          const isRejected = clip.status === "rejected";
          const sourceAtClip = sourceUrl ? new URL(sourceUrl) : null;
          sourceAtClip?.searchParams.set("t", `${Math.floor(clip.start)}s`);
          return (
            <Card
              key={clip.id}
              className={cn(
                "rounded-2xl border border-border py-0 ring-0",
                isRejected && "bg-card/60",
                isApproved && "border-success/35",
              )}
            >
              <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-start lg:p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold leading-snug [overflow-wrap:anywhere]">{clip.title}</h3>
                    {(isApproved || isRejected) && (
                      <Badge className={isApproved ? "bg-success/12 text-success" : "bg-muted text-muted-foreground"}>
                        {isApproved ? "Approved" : "Rejected"}
                      </Badge>
                    )}
                    <Badge className="bg-primary/12 text-primary tabular-nums">
                      {Math.round(clip.score)} AI score
                    </Badge>
                    {clip.category && (
                      <Badge
                        className={CATEGORY_COLORS[clip.category] ?? "bg-muted text-muted-foreground"}
                      >
                        {clip.category}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
                    <span>
                    {fmt(clip.start)} – {fmt(clip.end)} · {Math.round(clip.end - clip.start)}s
                    </span>
                    {sourceAtClip && (
                      <a
                        href={sourceAtClip.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-sm text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        aria-label={`Watch the source at ${fmt(clip.start)}`}
                      >
                        Watch source <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    )}
                  </div>
                  {clip.excerpt && (
                    <blockquote className="mt-3 border-l-2 border-primary/35 pl-3 text-sm leading-relaxed text-foreground/90 [overflow-wrap:anywhere]">
                      “{clip.excerpt}”
                    </blockquote>
                  )}
                  {clip.reason && (
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                      {clip.reason}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    variant={clip.hasStyleOverride ? "secondary" : "ghost"}
                    size="sm"
                    className="min-h-11 px-3"
                    onClick={() => onEditStyle(clip.id)}
                    disabled={pending}
                  >
                    <SlidersHorizontal className="size-4" aria-hidden />
                    {clip.hasStyleOverride ? "Custom style" : "Style"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11 px-3"
                    onClick={() => setTrimClip(clip)}
                    title="Trim clip"
                  >
                    <Scissors className="size-4" aria-hidden />
                    Trim
                  </Button>
                  <Button
                    variant={isApproved ? "default" : "secondary"}
                    size="sm"
                    className="min-h-11 px-3"
                    onClick={() => toggle(clip, true)}
                    disabled={pending || isApproved}
                    aria-pressed={isApproved}
                  >
                    <Check className="size-4" aria-hidden />
                    {isApproved ? "Approved" : "Approve"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggle(clip, false)}
                    disabled={pending || isRejected}
                    title="Reject"
                    className="min-h-11 min-w-11 px-2 text-destructive hover:text-destructive"
                  >
                    <X className="size-4" aria-hidden />
                    <span className="sr-only">Reject</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {trimClip && (
        <TrimDialog
          clipId={trimClip.id}
          clipTitle={trimClip.title}
          open={Boolean(trimClip)}
          onOpenChange={(open) => !open && setTrimClip(null)}
          onSaved={onChanged}
        />
      )}

      <Dialog open={confirmRender} onOpenChange={setConfirmRender}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clapperboard className="size-5 text-primary" aria-hidden />
              Render {approved} clip{approved === 1 ? "" : "s"}?
            </DialogTitle>
            <DialogDescription>
              This downloads the source segments and renders {approved} vertical clip
              {approved === 1 ? "" : "s"} (~{Math.round(approvedSeconds / 60)} min of footage).
              Rendering runs one clip at a time and is CPU-intensive.
            </DialogDescription>
          </DialogHeader>

          {heavy && (
            <div className="flex items-start gap-2.5 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              <p className="text-muted-foreground">
                That&apos;s a lot of clips — expect your machine to run hard and warm for a while.
                You can reject some first, or lower <span className="font-medium">RENDER_CONCURRENCY</span>{" "}
                to keep it cooler.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmRender(false)}>
              Cancel
            </Button>
            <Button onClick={onRender}>
              <Clapperboard className="size-4" aria-hidden />
              Render {approved}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
