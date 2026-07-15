"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { ClipboardCheck, Copy, Loader2, Scissors, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildClipFinderParts, DEFAULT_PART_CHARS } from "@/lib/pipeline/manual";
import { submitClipFinderOutput } from "./actions";

type ClipFinder = {
  title: string;
  lines: string[];
  minLength: number;
  maxLength: number;
  clipCount: number | "auto";
};

const STORAGE_KEY = "aiClipperPartChars";
const MIN = 4_000;
const MAX = 40_000;
const STEP = 1_000;

export function ManualFinder({
  videoId,
  clipFinder,
  onLoaded,
}: {
  videoId: string;
  clipFinder: ClipFinder;
  onLoaded: () => void;
}) {
  const [maxChars, setMaxChars] = useState(DEFAULT_PART_CHARS);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [output, setOutput] = useState("");
  const [loading, startLoading] = useTransition();

  // Remember the user's preferred part size across videos/sessions.
  useEffect(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    if (Number.isFinite(saved) && saved >= MIN) setMaxChars(Math.min(MAX, saved));
  }, []);

  function updateMaxChars(value: number) {
    const v = Math.min(MAX, Math.max(MIN, value));
    setMaxChars(v);
    localStorage.setItem(STORAGE_KEY, String(v));
    setCopiedIdx(null);
  }

  const parts = useMemo(
    () => buildClipFinderParts(clipFinder, maxChars),
    [clipFinder, maxChars],
  );
  const multi = parts.length > 1;

  async function copyPart(text: string, idx: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((c) => (c === idx ? null : c)), 2000);
    } catch {
      toast.error("Couldn't copy — select the text and copy manually.");
    }
  }

  function loadClips() {
    startLoading(async () => {
      const result = await submitClipFinderOutput(videoId, output);
      if (result.ok) {
        toast.success(result.message);
        onLoaded();
      } else {
        toast.error(result.message, { duration: 8000 });
      }
    });
  }

  return (
    <Card className="mt-8 border-warning/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-5 text-warning" aria-hidden />
          Find clips with your own AI
        </CardTitle>
        <CardDescription>
          Copy the prompt, paste it into ChatGPT / Claude / any AI chat, then paste the JSON it
          returns back here. No API cost.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {/* Part-size control — the transcript is split to fit your AI's input box */}
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="part-size" className="flex items-center gap-1.5 text-sm font-medium">
              <Scissors className="size-4 text-muted-foreground" aria-hidden />
              Max characters per paste
            </label>
            <span className="tabular-nums text-sm text-muted-foreground">
              {maxChars.toLocaleString()}
            </span>
          </div>
          <input
            id="part-size"
            type="range"
            min={MIN}
            max={MAX}
            step={STEP}
            value={maxChars}
            onChange={(e) => updateMaxChars(Number(e.target.value))}
            className="mt-2 w-full accent-primary"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {multi ? (
              <>
                Transcript split into <span className="font-medium text-foreground">{parts.length} parts</span>{" "}
                — paste them in order. Lower this if your AI truncates long pastes; raise it to paste fewer parts. (~4 chars ≈ 1 token.)
              </>
            ) : (
              <>Fits in one paste. Lower this if your AI truncates it. (~4 chars ≈ 1 token.)</>
            )}
          </p>
        </div>

        {/* Step 1: the prompt part(s) */}
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium">
            {multi
              ? "1. Copy each part into your AI in order"
              : "1. Copy this prompt into your AI"}
          </p>
          {multi && (
            <p className="-mt-1 text-xs text-muted-foreground">
              Your AI will reply “OK — send the next part” after each one. After the{" "}
              <span className="font-medium text-foreground">final</span> part it returns the JSON — paste that below.
            </p>
          )}

          {parts.map((part, i) => {
            const isLast = i === parts.length - 1;
            return (
              <div key={i}>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    {multi ? (
                      <>
                        Part {i + 1} of {parts.length}
                        {isLast && <span className="text-primary"> · returns the JSON</span>}
                        <span className="ml-1.5 tabular-nums opacity-70">
                          ({part.length.toLocaleString()} chars)
                        </span>
                      </>
                    ) : (
                      <span className="tabular-nums opacity-70">
                        {part.length.toLocaleString()} chars
                      </span>
                    )}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => copyPart(part, i)}>
                    {copiedIdx === i ? (
                      <ClipboardCheck className="size-4 text-success" aria-hidden />
                    ) : (
                      <Copy className="size-4" aria-hidden />
                    )}
                    {copiedIdx === i ? "Copied" : multi ? `Copy part ${i + 1}` : "Copy prompt"}
                  </Button>
                </div>
                <textarea
                  readOnly
                  value={part}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-32 w-full resize-y rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono text-xs leading-relaxed text-muted-foreground outline-none"
                />
              </div>
            );
          })}
        </div>

        {/* Step 2: paste the result */}
        <div>
          <p className="mb-2 text-sm font-medium">2. Paste the AI&apos;s JSON response</p>
          <textarea
            value={output}
            onChange={(e) => setOutput(e.target.value)}
            placeholder='{ "clips": [ { "startIndex": 12, "endIndex": 18, "title": "…", … } ] }'
            className="h-32 w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div>
          <Button onClick={loadClips} disabled={loading || !output.trim()}>
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Wand2 className="size-4" aria-hidden />
            )}
            Load clips
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
