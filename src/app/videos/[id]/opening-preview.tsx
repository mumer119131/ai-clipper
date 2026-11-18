"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RenderStyle } from "@/lib/generation-settings";
import { OPENING_PREVIEW_SECONDS } from "@/lib/opening";

export function OpeningPreview({ clipId, style, disabled }: { clipId: string; style: RenderStyle; disabled: boolean }) {
  const [video, setVideo] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController>(null);
  const asset = useRef<string>(null);
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => () => {
    request.current?.abort();
    if (asset.current) URL.revokeObjectURL(asset.current);
  }, []);

  async function generate() {
    if (video && player.current) {
      player.current.currentTime = 0;
      void player.current.play().catch(() => {});
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/clips/${clipId}/opening-preview`, {
        method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify(style),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Could not prepare the preview.");
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      asset.current = URL.createObjectURL(blob);
      setVideo(asset.current);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not prepare the preview.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <div className="grid gap-2">
      <Button type="button" variant="outline" className="min-h-11 justify-self-start" disabled={disabled || loading} onClick={generate}>
        {loading ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />}
        {loading ? "Preparing preview…" : video ? "Replay opening" : `Preview first ${OPENING_PREVIEW_SECONDS} seconds`}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {video && (
        <video ref={player} src={video} controls autoPlay playsInline aria-label="Opening preview"
          className="mx-auto aspect-[9/16] w-full max-w-44 rounded-lg bg-black" />
      )}
    </div>
  );
}
