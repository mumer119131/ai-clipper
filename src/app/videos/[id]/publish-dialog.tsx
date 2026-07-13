"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, MonitorPlay } from "lucide-react";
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
import { publishClipToYoutube } from "./actions";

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
  const [publishing, startPublishing] = useTransition();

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
            Uploads to your connected channel. Unverified apps land as private drafts.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="grid gap-2">
            <Label htmlFor="yt-title">Title</Label>
            <Input
              id="yt-title"
              value={title}
              maxLength={100}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="yt-desc">Description</Label>
            <textarea
              id="yt-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="min-h-24 w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          <Button onClick={onPublish} disabled={publishing || !title.trim()}>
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
