"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPkt, pktInputToUtcIso, toPktInputValue } from "@/lib/schedule";
import type { VideoPayload } from "@/lib/video-payload";
import { LEGACY_YOUTUBE_QUOTA, YOUTUBE_API_QUOTA, YOUTUBE_CHANNEL_LIMIT, YOUTUBE_RETRY_NOW } from "@/lib/youtube-quota";
import { rescheduleAutopilotUpload, setYoutubeUploadsPaused, updateAutopilotUpload } from "./actions";
import { qualityAllowsUpload } from "@/lib/quality";

type Clip = VideoPayload["clips"][number];

function uploadLabel(upload: NonNullable<Clip["youtubeUpload"]>) {
  switch (upload.status) {
    case "uploading": return "Uploading";
    case "checking": return "Checking YouTube processing";
    case "done": return upload.slot ? "Schedule confirmed" : upload.mode === "public" ? "Published publicly" : "Uploaded privately";
    case "attention": return "Needs attention";
    case "skipped": return "Skipped";
    case "pending":
      if (Date.parse(upload.nextAttempt) === YOUTUBE_RETRY_NOW) return "Retry queued";
      return upload.error ? "Waiting to retry" : "Queued";
    default: return "Queued";
  }
}

export function YoutubeQueue({ videoId, clips, paused, onChanged }: {
  videoId: string;
  clips: Clip[];
  paused: boolean;
  onChanged: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [editingSlot, setEditingSlot] = useState<{ clipId: string; value: string } | null>(null);
  const uploads = clips.flatMap((clip) => clip.youtubeUpload ? [{ clip, upload: clip.youtubeUpload }] : []);
  const errors = new Set(uploads.map(({ upload }) => upload.error));
  const channelLimited = errors.has(YOUTUBE_CHANNEL_LIMIT);
  const apiLimited = errors.has(YOUTUBE_API_QUOTA);
  const legacyLimit = errors.has(LEGACY_YOUTUBE_QUOTA);

  function change(clipId: string, action: "retry" | "skip" | "restore") {
    startTransition(async () => {
      const result = await updateAutopilotUpload(clipId, action);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      onChanged();
    });
  }

  return (
    <section className="mt-8 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="youtube-queue">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="youtube-queue" className="text-lg font-semibold">YouTube queue</h2>
          {paused && <p className="text-sm text-muted-foreground">Uploads paused</p>}
        </div>
        <Button type="button" variant="outline" disabled={pending} onClick={() => startTransition(async () => {
          await setYoutubeUploadsPaused(videoId, !paused);
          onChanged();
        })}>
          {paused ? "Resume uploads" : "Pause uploads"}
        </Button>
      </div>
      {(channelLimited || apiLimited || legacyLimit) && (
        <div className="mt-3 space-y-2 rounded-lg border border-border bg-muted/50 p-3 text-sm text-muted-foreground">
          {legacyLimit && <p>YouTube reported a limit. Retry one clip to check again and identify the limit if YouTube still rejects the upload.</p>}
          {(channelLimited || legacyLimit) && (
            <p>
              Channel upload limits apply across YouTube. For a higher daily limit, check{" "}
              <a className="text-primary underline" href="https://studio.youtube.com/" target="_blank" rel="noreferrer">YouTube Studio</a>
              {" → Settings → Channel → Feature eligibility."}
            </p>
          )}
          {(apiLimited || legacyLimit) && (
            <p>
              API quota resets at midnight Pacific time. Check usage for your project in{" "}
              <a className="text-primary underline" href="https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas" target="_blank" rel="noreferrer">Google Cloud</a>.
            </p>
          )}
        </div>
      )}
      {uploads.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Finished clips will enter the queue after rendering.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {uploads.map(({ clip, upload }) => (
            <li key={clip.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium [overflow-wrap:anywhere]">{clip.title}</p>
                <p className="text-sm text-muted-foreground">
                  {upload.status === "pending" && !upload.hasSession && !upload.videoUrl && !qualityAllowsUpload(clip.qualityStatus)
                    ? "Held for quality review" : uploadLabel(upload)}{upload.slot ? ` · ${formatPkt(Date.parse(upload.slot))}` : ""}
                </p>
                {upload.status === "pending" && !upload.hasSession && !upload.videoUrl && !qualityAllowsUpload(clip.qualityStatus) &&
                  <Link href="/review" className="inline-flex min-h-11 items-center text-sm text-primary underline">Review export</Link>}
                {upload.error && <p className="mt-1 text-sm text-muted-foreground">{upload.error}</p>}
                {!paused && Date.parse(upload.nextAttempt) > YOUTUBE_RETRY_NOW &&
                  upload.error && ["pending", "checking"].includes(upload.status) && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Next attempt · <time dateTime={upload.nextAttempt}>{formatPkt(Date.parse(upload.nextAttempt))}</time>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {upload.videoUrl && <a className="text-sm text-primary underline" href={upload.videoUrl} target="_blank" rel="noreferrer">View on YouTube</a>}
                {(upload.status === "attention" ||
                  (["pending", "checking"].includes(upload.status) && upload.error &&
                    Date.parse(upload.nextAttempt) !== YOUTUBE_RETRY_NOW)) && (
                  <Button size="sm" variant="outline" disabled={pending || paused} onClick={() => change(clip.id, "retry")}>
                    Retry now
                  </Button>
                )}
                {["pending", "attention"].includes(upload.status) && !upload.hasSession && !upload.videoUrl && (
                  <>
                    {upload.mode === "scheduled" && (
                      <Button size="sm" variant="ghost" disabled={pending} onClick={() => setEditingSlot({
                        clipId: clip.id,
                        value: upload.slot ? toPktInputValue(Date.parse(upload.slot)) : "",
                      })}>Change time</Button>
                    )}
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => change(clip.id, "skip")}>Skip</Button>
                  </>
                )}
                {upload.status === "skipped" && !clip.youtubeUrl && <Button size="sm" variant="outline" disabled={pending} onClick={() => change(clip.id, "restore")}>Queue upload</Button>}
              </div>
              {editingSlot?.clipId === clip.id && (
                <form className="flex w-full flex-wrap items-center gap-2" onSubmit={(event) => {
                  event.preventDefault();
                  if (!editingSlot.value) return;
                  const time = pktInputToUtcIso(editingSlot.value);
                  startTransition(async () => {
                    const result = await rescheduleAutopilotUpload(clip.id, time);
                    if (result.ok) {
                      toast.success(result.message);
                      setEditingSlot(null);
                    } else toast.error(result.message);
                    onChanged();
                  });
                }}>
                  <Input className="w-auto" type="datetime-local" aria-label="Posting time in PKT" required
                    value={editingSlot.value} onChange={(event) => setEditingSlot({ clipId: clip.id, value: event.target.value })} />
                  <Button type="submit" size="sm" disabled={pending}>Save time (PKT)</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setEditingSlot(null)}>Cancel</Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
