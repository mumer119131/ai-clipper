"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { QualityReport } from "@/lib/quality";
import { checkQuality, reviewExport } from "./actions";

export function ReviewItem({ clip }: { clip: {
  id: string; videoId: string; title: string; renderVersion: string | null;
  qualityStatus: string; report: QualityReport | null;
} }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const openingOnly = useRef(false);
  function decide(decision: "approve" | "reject") {
    setError("");
    startTransition(async () => {
      const result = await reviewExport(clip.id, clip.renderVersion, decision);
      if (result.ok) toast.success(result.message);
      else setError(result.message);
    });
  }
  return (
    <article className="grid gap-6 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:p-5">
      <div className="grid content-start gap-2">
        <video ref={video} controls playsInline preload="metadata"
          src={`/api/clips/${clip.id}/file?v=${encodeURIComponent(clip.renderVersion ?? clip.report?.checkedAt ?? "legacy")}`}
          aria-label={clip.title} className="aspect-[9/16] w-full max-w-44 rounded-lg bg-black"
          onTimeUpdate={() => {
            if (openingOnly.current && video.current && video.current.currentTime >= 5) {
              video.current.pause();
              openingOnly.current = false;
            }
          }} />
        <Button type="button" variant="outline" className="min-h-11" onClick={() => {
          if (!video.current) return;
          openingOnly.current = true;
          video.current.currentTime = 0;
          void video.current.play().catch(() => setError("Use the video controls to play this export."));
        }}>Play opening</Button>
      </div>
      <div className="flex min-w-0 flex-col items-start">
        <p className="eyebrow mb-3">Export review</p>
        <h2 className="text-lg font-semibold">{clip.title}</h2>
        <p className="mt-3 rounded-full border border-warning/20 bg-warning/8 px-3 py-1 text-xs capitalize text-warning">{clip.qualityStatus === "review" ? "Needs review" : clip.qualityStatus}</p>
        {clip.report?.technicalFailure && <p className="mt-3 text-sm text-destructive">{clip.report.technicalFailure}</p>}
        {Boolean(clip.report?.issues.length) && (
          <ul className="mt-4 w-full list-disc space-y-2 rounded-xl border border-border bg-background/40 py-4 pr-4 pl-9 text-sm leading-relaxed">
            {clip.report!.issues.map((issue) => <li key={issue.code}>{issue.message}</li>)}
          </ul>
        )}
        {clip.report && <details className="mt-3 text-sm text-muted-foreground">
          <summary className="min-h-11 cursor-pointer py-2">Completed checks</summary>
          <ul className="list-disc pl-5">{clip.report.checks.map((check) => <li key={check}>{check}</li>)}</ul>
        </details>}
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        <div className="mt-6 flex w-full flex-wrap gap-2 border-t border-border pt-5">
          {clip.qualityStatus === "pending" ? (
            <Button disabled={pending} className="min-h-11" onClick={() => startTransition(async () => {
              const result = await checkQuality(clip.id);
              if (!result.ok) setError(result.message);
            })}>{pending ? "Checking…" : "Run checks"}</Button>
          ) : (
            <>
              <Button disabled={pending || Boolean(clip.report?.technicalFailure)} className="min-h-11" onClick={() => decide("approve")}>
                Approve export
              </Button>
              <Button variant="outline" disabled={pending} className="min-h-11" onClick={() => decide("reject")}>Hold export</Button>
            </>
          )}
          <Link href={`/videos/${clip.videoId}`} className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary underline">
            Edit or re-render
          </Link>
        </div>
      </div>
    </article>
  );
}
