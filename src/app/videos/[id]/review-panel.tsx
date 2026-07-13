"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, CheckCheck, Clapperboard, Loader2, Scissors, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { approveAllClips, renderApprovedClips, setClipApproval } from "./actions";
import { TrimDialog } from "./trim-dialog";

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
};

const CATEGORY_COLORS: Record<string, string> = {
  funny: "bg-warning/15 text-warning",
  emotional: "bg-primary/15 text-primary",
  insightful: "bg-info/15 text-info",
  controversial: "bg-destructive/15 text-destructive",
  surprising: "bg-success/15 text-success",
};

function fmt(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ReviewPanel({
  videoId,
  clips,
  onChanged,
}: {
  videoId: string;
  clips: ReviewClip[];
  onChanged: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [trimClip, setTrimClip] = useState<ReviewClip | null>(null);

  const approved = clips.filter((c) => c.status === "approved").length;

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
    startTransition(async () => {
      const result = await renderApprovedClips(videoId);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      onChanged();
    });
  }

  return (
    <section className="mt-8" aria-label="Review suggested clips">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Clapperboard className="size-5 text-primary" aria-hidden />
          Review suggestions
        </h2>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onApproveAll} disabled={pending}>
            <CheckCheck className="size-4" aria-hidden />
            Approve all
          </Button>
          <Button size="sm" onClick={onRender} disabled={pending || approved === 0}>
            {pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Clapperboard className="size-4" aria-hidden />
            )}
            Render {approved > 0 ? `${approved} clip${approved === 1 ? "" : "s"}` : "clips"}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {clips.map((clip) => {
          const isApproved = clip.status === "approved";
          const isRejected = clip.status === "rejected";
          return (
            <Card
              key={clip.id}
              className={cn(
                "py-0 transition-opacity",
                isRejected && "opacity-50",
                isApproved && "border-success/40",
              )}
            >
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{clip.title}</p>
                    <Badge className="bg-primary/15 text-primary tabular-nums">
                      {Math.round(clip.score)}
                    </Badge>
                    {clip.category && (
                      <Badge
                        className={CATEGORY_COLORS[clip.category] ?? "bg-muted text-muted-foreground"}
                      >
                        {clip.category}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                    {fmt(clip.start)} – {fmt(clip.end)} · {Math.round(clip.end - clip.start)}s
                  </p>
                  {clip.excerpt && (
                    <p className="mt-2 line-clamp-2 text-sm italic text-muted-foreground">
                      “{clip.excerpt}”
                    </p>
                  )}
                  {clip.reason && (
                    <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                      {clip.reason}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setTrimClip(clip)}
                    title="Trim clip"
                  >
                    <Scissors className="size-4" aria-hidden />
                    Trim
                  </Button>
                  <Button
                    variant={isApproved ? "default" : "secondary"}
                    size="sm"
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
                    className="text-destructive hover:text-destructive"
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
    </section>
  );
}
