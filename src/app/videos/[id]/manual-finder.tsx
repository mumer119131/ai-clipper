"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ClipboardCheck, Copy, Loader2, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { submitClipFinderOutput } from "./actions";

export function ManualFinder({
  videoId,
  prompt,
  onLoaded,
}: {
  videoId: string;
  prompt: string;
  onLoaded: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [output, setOutput] = useState("");
  const [loading, startLoading] = useTransition();

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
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
        {/* Step 1: the prompt */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">1. Copy this prompt</p>
            <Button size="sm" variant="secondary" onClick={copyPrompt}>
              {copied ? (
                <ClipboardCheck className="size-4 text-success" aria-hidden />
              ) : (
                <Copy className="size-4" aria-hidden />
              )}
              {copied ? "Copied" : "Copy prompt"}
            </Button>
          </div>
          <textarea
            readOnly
            value={prompt}
            onFocus={(e) => e.currentTarget.select()}
            className="h-40 w-full resize-y rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono text-xs leading-relaxed text-muted-foreground outline-none"
          />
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
