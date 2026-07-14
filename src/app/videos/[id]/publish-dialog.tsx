"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarClock, Loader2, MonitorPlay, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  getScheduleSuggestion,
  prepareClipMetadata,
  publishClipToYoutube,
  scheduleClipUpload,
} from "./actions";
import { formatPkt, pktInputToUtcIso, suggestNextSlot, toPktInputValue } from "@/lib/schedule";

type Privacy = "private" | "unlisted" | "public";
type Mode = "now" | "schedule";

export function PublishDialog({
  clipId,
  defaultTitle,
  defaultDescription,
  open,
  onOpenChange,
  onPublished,
}: {
  clipId: string;
  defaultTitle: string;
  defaultDescription: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPublished: () => void;
}) {
  const [title, setTitle] = useState(defaultTitle);
  const [description, setDescription] = useState(defaultDescription);
  const [privacy, setPrivacy] = useState<Privacy>("private");
  const [mode, setMode] = useState<Mode>("now");
  const [when, setWhen] = useState(""); // datetime-local value, PKT wall-clock
  const [suggestLabel, setSuggestLabel] = useState<string | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [aiWritten, setAiWritten] = useState(false);
  const [publishing, startPublishing] = useTransition();

  // Fetch (and cache) AI-written title/description when the dialog opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingMeta(true);
    setMode("now");
    prepareClipMetadata(clipId)
      .then((meta) => {
        if (cancelled) return;
        if (meta.title) setTitle(meta.title);
        if (meta.description) setDescription(meta.description);
        setAiWritten(meta.generated);
      })
      .finally(() => !cancelled && setLoadingMeta(false));
    return () => {
      cancelled = true;
    };
  }, [open, clipId]);

  // When switching to Schedule the first time, fetch a suggested slot.
  // Falls back to a client-side suggestion so the field is never left blank.
  useEffect(() => {
    if (mode !== "schedule" || when) return;
    let cancelled = false;
    getScheduleSuggestion()
      .then((s) => {
        if (cancelled) return;
        setWhen(s.inputValue);
        setSuggestLabel(s.label);
      })
      .catch(() => {
        if (cancelled) return;
        const ms = suggestNextSlot([], Date.now());
        setWhen(toPktInputValue(ms));
        setSuggestLabel(formatPkt(ms));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, when]);

  function run() {
    const tags = Array.from(description.matchAll(/#(\w+)/g)).map((m) => m[1]);
    startPublishing(async () => {
      const result =
        mode === "schedule"
          ? await scheduleClipUpload(clipId, {
              title,
              description,
              tags,
              publishAtIso: pktInputToUtcIso(when),
            })
          : await publishClipToYoutube(clipId, { title, description, tags, privacy });
      if (result.ok) {
        toast.success(result.message, {
          action: result.url
            ? { label: "Open", onClick: () => window.open(result.url, "_blank") }
            : undefined,
          duration: 8000,
        });
        onOpenChange(false);
        onPublished();
      } else {
        toast.error(result.message, { duration: 8000 });
      }
    });
  }

  const busy = publishing || loadingMeta;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MonitorPlay className="size-5 text-primary" aria-hidden />
            Publish to YouTube
          </DialogTitle>
          <DialogDescription>
            {loadingMeta ? (
              <span className="flex items-center gap-1.5">
                <Sparkles className="size-3.5 animate-pulse" aria-hidden />
                Preparing title &amp; description…
              </span>
            ) : aiWritten ? (
              "AI-written title & description — edit as you like."
            ) : (
              "Uploads to your connected channel."
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {/* Now / Schedule toggle */}
          <div className="flex rounded-lg border border-border p-0.5" role="radiogroup" aria-label="When to publish">
            {(["now", "schedule"] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={cn(
                  "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors",
                  mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m === "now" ? (
                  <MonitorPlay className="size-4" aria-hidden />
                ) : (
                  <CalendarClock className="size-4" aria-hidden />
                )}
                {m === "now" ? "Publish now" : "Schedule"}
              </button>
            ))}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="yt-title">Title</Label>
            <div className="relative">
              <Input
                id="yt-title"
                value={title}
                maxLength={100}
                disabled={loadingMeta}
                onChange={(e) => setTitle(e.target.value)}
              />
              {loadingMeta && (
                <Loader2
                  className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
                  aria-hidden
                />
              )}
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="yt-desc">Description</Label>
            <textarea
              id="yt-desc"
              value={description}
              disabled={loadingMeta}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              className="min-h-28 w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            />
          </div>

          {mode === "now" ? (
            <div className="grid gap-2">
              <Label htmlFor="yt-privacy">Visibility</Label>
              <Select value={privacy} onValueChange={(v) => setPrivacy((v as Privacy) ?? "private")}>
                <SelectTrigger id="yt-privacy" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="private">Private</SelectItem>
                  <SelectItem value="unlisted">Unlisted</SelectItem>
                  <SelectItem value="public">Public</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Unverified apps are forced to private regardless — change it in YouTube Studio.
              </p>
            </div>
          ) : (
            <div className="grid gap-2">
              <Label htmlFor="yt-when">Publish at (PKT)</Label>
              <Input
                id="yt-when"
                type="datetime-local"
                value={when}
                onChange={(e) => setWhen(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {suggestLabel ? `Suggested next slot: ${suggestLabel}. ` : ""}
                Uploads now; YouTube publishes it at this time (auto-publish needs an audited app).
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={run}
            disabled={busy || !title.trim() || (mode === "schedule" && !when)}
          >
            {publishing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : mode === "schedule" ? (
              <CalendarClock className="size-4" aria-hidden />
            ) : (
              <MonitorPlay className="size-4" aria-hidden />
            )}
            {publishing ? "Uploading…" : mode === "schedule" ? "Schedule" : "Publish"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
