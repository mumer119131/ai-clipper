"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { setClipBounds } from "./actions";

type Word = { start: number; end: number; word: string };

type Context = {
  clipStart: number;
  clipEnd: number;
  windowStart: number;
  windowEnd: number;
  videoDuration: number;
  words: Word[];
};

function fmt(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Snap a boundary to the nearest word edge so cuts never land mid-word. */
function snapToWord(t: number, words: Word[], edge: "start" | "end"): number {
  if (words.length === 0) return t;
  let best = edge === "start" ? words[0].start : words[words.length - 1].end;
  let bestDist = Infinity;
  for (const w of words) {
    const v = edge === "start" ? w.start : w.end;
    const d = Math.abs(v - t);
    if (d < bestDist) {
      bestDist = d;
      best = v;
    }
  }
  return best;
}

export function TrimDialog({
  clipId,
  clipTitle,
  open,
  onOpenChange,
  onSaved,
}: {
  clipId: string;
  clipTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [ctx, setCtx] = useState<Context | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    if (!open) return;
    setCtx(null);
    setRange(null);
    fetch(`/api/clips/${clipId}/context`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: Context) => {
        setCtx(data);
        setRange([data.clipStart, data.clipEnd]);
      })
      .catch(() => toast.error("Could not load the transcript for this clip."));
  }, [open, clipId]);

  const [lo, hi] = range ?? [0, 0];

  const included = useMemo(() => {
    if (!ctx) return new Set<number>();
    const set = new Set<number>();
    ctx.words.forEach((w, i) => {
      if (w.start >= lo - 0.05 && w.start <= hi) set.add(i);
    });
    return set;
  }, [ctx, lo, hi]);

  function commitSnap([a, b]: [number, number]) {
    if (!ctx) return;
    const start = snapToWord(a, ctx.words, "start");
    const end = Math.max(start + 10, snapToWord(b, ctx.words, "end"));
    setRange([Math.round(start * 10) / 10, Math.round(end * 10) / 10]);
  }

  function onSave() {
    if (!range) return;
    startSaving(async () => {
      const result = await setClipBounds(clipId, range[0], range[1]);
      if (result.ok) {
        toast.success(result.message);
        onOpenChange(false);
        onSaved();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Trim “{clipTitle}”</DialogTitle>
          <DialogDescription>
            Drag the handles — they snap to word boundaries. Highlighted words are included.
          </DialogDescription>
        </DialogHeader>

        {!ctx || !range ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-muted/30 p-4 leading-relaxed">
              {ctx.words.map((w, i) => (
                <button
                  key={`${w.start}-${i}`}
                  type="button"
                  title={fmt(w.start)}
                  onClick={() => {
                    // Click a word to move the nearer boundary onto it
                    const [a, b] = range;
                    const distToStart = Math.abs(w.start - a);
                    const distToEnd = Math.abs(w.end - b);
                    if (distToStart <= distToEnd) commitSnap([w.start, b]);
                    else commitSnap([a, w.end]);
                  }}
                  className={
                    included.has(i)
                      ? "rounded-sm bg-primary/25 px-0.5 text-foreground"
                      : "px-0.5 text-muted-foreground/60 hover:text-muted-foreground"
                  }
                >
                  {w.word}{" "}
                </button>
              ))}
            </div>

            <Slider
              min={ctx.windowStart}
              max={ctx.windowEnd}
              step={0.1}
              value={range}
              onValueChange={(vals) => setRange(vals as [number, number])}
              onValueCommitted={(vals: number | readonly number[]) =>
                commitSnap(vals as [number, number])
              }
              aria-label="Clip trim range"
            />

            <div className="flex items-center justify-between text-sm">
              <span className="tabular-nums text-muted-foreground">
                {fmt(lo)} → {fmt(hi)}
              </span>
              <span className="font-medium tabular-nums">{Math.round(hi - lo)}s</span>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={onSave} disabled={saving || !range}>
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Save trim
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
