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
import { SplitScreenEditor } from "./split-screen-editor";
import { OpeningPreview } from "./opening-preview";
import type { OpeningSuggestion } from "@/lib/opening";

export function ClipEditDialog({
  mode,
  clipTitle,
  clipId,
  clipDuration,
  initial,
  projectStyle,
  sourcePreview,
  sourceUrl,
  musicTracks,
  open,
  onOpenChange,
  onDone,
  onSave,
}: {
  mode: "export" | "review" | "project";
  clipTitle: string;
  clipId?: string;
  clipDuration?: number;
  initial: RenderStyle;
  projectStyle?: RenderStyle;
  sourcePreview?: string;
  sourceUrl?: string;
  musicTracks: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
  onSave: (style: RenderStyle | null) => Promise<{ ok: boolean; message: string }>;
}) {
  const [style, setStyle] = useState<RenderStyle>(initial);
  const [splitEnabled, setSplitEnabled] = useState(Boolean(initial.splitScreen));
  const [saving, startSaving] = useTransition();
  const [useDefaults, setUseDefaults] = useState(false);
  const exporting = mode === "export";
  const [openingSuggestion, setOpeningSuggestion] = useState<OpeningSuggestion | null>(null);
  useEffect(() => {
    if (!clipId || !open) return;
    const controller = new AbortController();
    fetch(`/api/clips/${clipId}/opening-preview`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((body) => { if (!controller.signal.aborted) setOpeningSuggestion(body?.suggestion ?? null); })
      .catch(() => {});
    return () => controller.abort();
  }, [clipId, open]);

  function save() {
    startSaving(async () => {
      const result = await onSave(useDefaults ? null : style);
      if (result.ok) {
        toast.success(result.message);
        onOpenChange(false);
        onDone();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`flex max-h-[90vh] flex-col gap-0 p-0 ${splitEnabled ? "sm:max-w-2xl" : "sm:max-w-lg"}`}>
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="size-5 text-primary" aria-hidden />
            {mode === "project" ? "Project style" : "Edit clip style"}
          </DialogTitle>
          <DialogDescription>
            {mode === "project"
              ? "Clips inherit these settings for their next render. Per-clip overrides take priority."
              : clipTitle}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {!splitEnabled && style.cropMode === "manual" && sourcePreview && (
            <video
              controls
              playsInline
              preload="metadata"
              src={sourcePreview}
              aria-label="Manual crop preview"
              className="mx-auto aspect-[9/16] w-36 rounded-lg bg-black object-cover"
              style={{ objectPosition: `${style.cropFocus * 100}% center` }}
            />
          )}
          {!splitEnabled && style.cropMode === "manual" && !sourcePreview && sourceUrl && (
            <a href={sourceUrl} target="_blank" rel="noreferrer" className="text-sm text-primary underline">
              View source at clip start
            </a>
          )}
          <RenderStyleControls
            value={style}
            onChange={(patch) => {
              setUseDefaults(false);
              setStyle((s) => ({ ...s, ...patch }));
            }}
            musicTracks={musicTracks}
            sourceUrl={sourceUrl ?? undefined}
            clipDuration={clipDuration}
            openingSuggestion={openingSuggestion}
            openingPreview={clipId && <OpeningPreview key={JSON.stringify(style)} clipId={clipId} style={style}
              disabled={saving || (splitEnabled && !style.splitScreen)} />}
            splitEnabled={splitEnabled}
            splitEditor={clipId && <SplitScreenEditor
              clipId={clipId} enabled={splitEnabled} value={style.splitScreen}
              onEnabled={(enabled) => {
                setUseDefaults(false);
                setSplitEnabled(enabled);
                if (!enabled) setStyle((current) => ({ ...current, splitScreen: null }));
              }}
              onChange={(splitScreen) => {
                setUseDefaults(false);
                setStyle((current) => ({ ...current, splitScreen }));
              }}
            />}
          />
        </div>

        <DialogFooter className="flex-wrap border-t border-border px-6 py-4">
          {projectStyle && (
            <Button variant="ghost" disabled={saving || useDefaults} onClick={() => {
              setStyle(projectStyle);
              setSplitEnabled(Boolean(projectStyle.splitScreen));
              setUseDefaults(true);
            }}>
              Use project style
            </Button>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || (splitEnabled && !style.splitScreen)}>
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : exporting ? (
              <RefreshCw className="size-4" aria-hidden />
            ) : null}
            {exporting ? "Save & re-render" : "Save style"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
