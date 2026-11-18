"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Music2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { TiktokCreator, TiktokPrivacy } from "@/lib/tiktok";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { pktInputToUtcIso } from "@/lib/schedule";

const PRIVACY_LABELS: Record<TiktokPrivacy, string> = {
  SELF_ONLY: "Private (only me)",
  FOLLOWER_OF_CREATOR: "Followers",
  MUTUAL_FOLLOW_FRIENDS: "Friends",
  PUBLIC_TO_EVERYONE: "Public",
};

export function TiktokDialog({
  clipId,
  defaultCaption,
  open,
  onOpenChange,
  onChanged,
}: {
  clipId: string;
  defaultCaption: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const [caption, setCaption] = useState(defaultCaption.slice(0, 2200));
  const [privacy, setPrivacy] = useState<TiktokPrivacy | null>(null);
  const [creator, setCreator] = useState<(TiktokCreator & { openId: string; duration: number }) | null>(null);
  const [creatorError, setCreatorError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [posting, setPosting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [when, setWhen] = useState("");
  const [schedule, setSchedule] = useState(false);
  const [consent, setConsent] = useState(false);
  const durationTooLong = creator !== null && creator.duration > creator.maxDuration;

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch(`/api/clips/${clipId}/tiktok`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load TikTok posting settings.");
        if (!controller.signal.aborted) setCreator(data);
      } catch (err) {
        if (!controller.signal.aborted) {
          setCreatorError(err instanceof Error ? err.message : "Could not load TikTok posting settings.");
        }
      }
    })();
    return () => controller.abort();
  }, [clipId, open, reload]);

  async function run() {
    if (!creator || !privacy || !consent || durationTooLong) return;
    setPosting(true);
    setProgress(0);
    let result: { ok: boolean; message?: string } | null = null;

    try {
      const res = await fetch(`/api/clips/${clipId}/tiktok`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          caption, privacy, creatorUsername: creator.username, openId: creator.openId, consent,
          ...(schedule && { scheduledAt: pktInputToUtcIso(when) }),
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Could not start the TikTok upload.");
      }
      if (schedule) {
        const data = await res.json();
        if (!data.scheduled) throw new Error("Could not confirm the schedule.");
        toast.success("TikTok upload scheduled.");
        onChanged();
        onOpenChange(false);
        return;
      }
      if (!res.body) throw new Error("Could not confirm the upload. Check the clip’s TikTok status.");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const msg = JSON.parse(line);
          if (msg.type === "progress") setProgress(msg.value);
          else if (msg.type === "submitted") result = { ok: true };
          else if (msg.type === "error") result = { ok: false, message: msg.message };
        }
      }
    } catch (err) {
      result = {
        ok: false,
        message: err instanceof Error ? err.message : "Could not confirm the upload. Check the clip’s TikTok status.",
      };
    } finally {
      setPosting(false);
    }
    onChanged();
    if (result?.ok) {
      toast.success("Uploaded to TikTok. Check the clip for its publishing status.");
      onOpenChange(false);
    } else {
      toast.error(result?.message ?? "Could not confirm the upload. Check the clip’s TikTok status.", { duration: 8000 });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !posting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg" showCloseButton={!posting}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Music2 className="size-5 text-primary" aria-hidden />
            Post to TikTok
          </DialogTitle>
          <DialogDescription>
            {creator ? `Upload to ${creator.nickname} (@${creator.username}).` : "Upload to your connected TikTok account."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <video controls playsInline preload="metadata" aria-label="TikTok export preview"
            className="max-h-52 w-full rounded-lg bg-black"
            src={`/api/clips/${clipId}/file`} />
          <div className="grid gap-2">
            <Label htmlFor="tt-caption">Caption</Label>
            <textarea
              id="tt-caption"
              value={caption}
              disabled={posting}
              maxLength={2200}
              onChange={(e) => { setCaption(e.target.value); setConsent(false); }}
              rows={4}
              className="min-h-24 w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            />
            <p className="text-xs text-muted-foreground">Hashtags in the caption become tags.</p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="tt-privacy">Who can see this</Label>
            <Select
              value={privacy}
              onValueChange={(value) => { setPrivacy(value); setConsent(false); }}
              disabled={posting || !creator?.privacyOptions.length}
            >
              <SelectTrigger id="tt-privacy" className="w-full">
                <SelectValue placeholder="Choose visibility" />
              </SelectTrigger>
              <SelectContent>
                {creator?.privacyOptions.map((p) => (
                  <SelectItem key={p} value={p}>
                    {PRIVACY_LABELS[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!creator && !creatorError && (
              <p role="status" className="text-xs text-muted-foreground">Loading TikTok visibility options…</p>
            )}
            {creatorError && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="text-sm text-destructive">{creatorError}</p>
                <Button variant="outline" size="sm" onClick={() => {
                  setCreatorError(null);
                  setReload((n) => n + 1);
                }}>
                  Try again
                </Button>
              </div>
            )}
            {creator && creator.privacyOptions.length === 0 && (
              <p role="alert" className="text-sm text-destructive">TikTok returned no visibility options for this account.</p>
            )}
            {durationTooLong && (
              <p role="alert" className="text-sm text-destructive">
                This account accepts videos up to {creator.maxDuration} seconds.
              </p>
            )}
          </div>

          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={schedule} disabled={posting} onChange={(event) => { setSchedule(event.target.checked); setConsent(false); }} />
            Schedule upload
          </label>
          {schedule && (
            <div className="grid gap-2">
              <Label htmlFor="tt-schedule">Upload time (PKT)</Label>
              <input id="tt-schedule" type="datetime-local" className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
                value={when} disabled={posting} onChange={(event) => { setWhen(event.target.value); setConsent(false); }} />
              <p className="text-xs text-muted-foreground">AI Clipper must be running to upload on time. TikTok processes the clip after upload.</p>
            </div>
          )}
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={consent} disabled={posting || !creator} onChange={(event) => setConsent(event.target.checked)} />
            I approve sending this clip to TikTok {schedule ? "at the selected time" : "now"}.
          </label>

          {posting && !schedule && (
            <div className="grid gap-1.5" aria-live="polite">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Uploading to TikTok…</span>
                <span className="tabular-nums">{Math.round(progress * 100)}%</span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={Math.round(progress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-200"
                  style={{ width: `${Math.max(3, progress * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={posting}>
            Cancel
          </Button>
          <Button onClick={run} disabled={posting || !caption.trim() || !privacy || !consent || (schedule && !when) || durationTooLong}>
            {posting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Music2 className="size-4" aria-hidden />
            )}
            {schedule ? posting ? "Scheduling…" : "Schedule upload" : posting ? "Posting…" : "Post"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
