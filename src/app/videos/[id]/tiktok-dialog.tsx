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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Privacy = "SELF_ONLY" | "FOLLOWER_OF_CREATOR" | "MUTUAL_FOLLOW_FRIENDS" | "PUBLIC_TO_EVERYONE";

const PRIVACY_LABELS: Record<Privacy, string> = {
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
  onPosted,
}: {
  clipId: string;
  defaultCaption: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPosted: () => void;
}) {
  const [caption, setCaption] = useState(defaultCaption);
  const [privacy, setPrivacy] = useState<Privacy>("SELF_ONLY");
  const [posting, setPosting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCaption(defaultCaption);
      setPrivacy("SELF_ONLY");
      setProgress(0);
      setStatusText(null);
    }
  }, [open, defaultCaption]);

  async function run() {
    setPosting(true);
    setProgress(0);
    setStatusText(null);
    let result: { ok: boolean; url?: string | null; message?: string } | null = null;

    try {
      const res = await fetch(`/api/clips/${clipId}/tiktok`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ caption, privacy }),
      });
      if (!res.body) throw new Error("no stream");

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
          else if (msg.type === "status") {
            setProgress(0.99);
            setStatusText("Processing on TikTok…");
          } else if (msg.type === "done") result = { ok: true, url: msg.url };
          else if (msg.type === "error") result = { ok: false, message: msg.message };
        }
      }
    } catch {
      result = { ok: false, message: "Upload failed — check your connection and try again." };
    }

    setPosting(false);
    if (result?.ok) {
      setProgress(1);
      toast.success("Posted to TikTok (private until you publish it in the app).", {
        action: result.url
          ? { label: "Open", onClick: () => window.open(result.url!, "_blank") }
          : undefined,
        duration: 8000,
      });
      onOpenChange(false);
      onPosted();
    } else {
      toast.error(result?.message ?? "Post failed.", { duration: 8000 });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Music2 className="size-5 text-primary" aria-hidden />
            Post to TikTok
          </DialogTitle>
          <DialogDescription>
            Uploads to your connected account. Unaudited apps post as private.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="grid gap-2">
            <Label htmlFor="tt-caption">Caption</Label>
            <textarea
              id="tt-caption"
              value={caption}
              maxLength={2200}
              onChange={(e) => setCaption(e.target.value)}
              rows={4}
              className="min-h-24 w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            />
            <p className="text-xs text-muted-foreground">Hashtags in the caption become tags.</p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="tt-privacy">Who can see this</Label>
            <Select value={privacy} onValueChange={(v) => setPrivacy((v as Privacy) ?? "SELF_ONLY")}>
              <SelectTrigger id="tt-privacy" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PRIVACY_LABELS) as Privacy[]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {PRIVACY_LABELS[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Sandbox / unaudited apps are forced to private regardless of this choice.
            </p>
          </div>

          {posting && (
            <div className="grid gap-1.5" aria-live="polite">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{statusText ?? "Uploading to TikTok…"}</span>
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
          <Button onClick={run} disabled={posting || !caption.trim()}>
            {posting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Music2 className="size-4" aria-hidden />
            )}
            {posting ? "Posting…" : "Post"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
