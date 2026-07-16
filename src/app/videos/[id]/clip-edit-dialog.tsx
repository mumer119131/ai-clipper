"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, RefreshCw, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { RenderStyle } from "@/lib/generation-settings";
import { RenderStyleControls } from "@/app/render-style-controls";
import { rerenderClip } from "./actions";

export function ClipEditDialog({
  clipId,
  clipTitle,
  initial,
  musicTracks,
  open,
  onOpenChange,
  onDone,
}: {
  clipId: string;
  clipTitle: string;
  initial: RenderStyle;
  musicTracks: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const [style, setStyle] = useState<RenderStyle>(initial);
  const [saving, startSaving] = useTransition();

  // Reset the form to the clip's current style each time the dialog opens.
  useEffect(() => {
    if (open) setStyle(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clipId]);

  function save() {
    startSaving(async () => {
      const result = await rerenderClip(clipId, style);
      if (result.ok) {
        toast.success("Re-rendering this clip with the new style…");
        onOpenChange(false);
        onDone();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="size-5 text-primary" aria-hidden />
            Edit clip style
          </DialogTitle>
          <DialogDescription className="line-clamp-1">
            “{clipTitle}” — changes re-render only this clip.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <RenderStyleControls
            value={style}
            onChange={(patch) => setStyle((s) => ({ ...s, ...patch }))}
            musicTracks={musicTracks}
          />
        </div>

        <DialogFooter className="border-t border-border px-6 py-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-4" aria-hidden />
            )}
            Save &amp; re-render
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
