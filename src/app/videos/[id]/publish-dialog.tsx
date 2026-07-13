"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, MonitorPlay, Sparkles } from "lucide-react";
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
import { prepareClipMetadata, publishClipToYoutube } from "./actions";

type Privacy = "private" | "unlisted" | "public";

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
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [aiWritten, setAiWritten] = useState(false);
  const [publishing, startPublishing] = useTransition();

  // Fetch (and cache) an AI-written title/description when the dialog opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingMeta(true);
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

  function onPublish() {
    // Description hashtags double as tags
    const tags = Array.from(description.matchAll(/#(\w+)/g)).map((m) => m[1]);
    startPublishing(async () => {
      const result = await publishClipToYoutube(clipId, { title, description, tags, privacy });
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
                Writing a title &amp; description…
              </span>
            ) : aiWritten ? (
              "AI-written title & description — edit as you like."
            ) : (
              "Uploads to your connected channel. Unverified apps land as private drafts."
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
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
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={onPublish} disabled={publishing || loadingMeta || !title.trim()}>
            {publishing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <MonitorPlay className="size-4" aria-hidden />
            )}
            {publishing ? "Uploading…" : "Publish"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
