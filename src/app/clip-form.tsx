"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Captions, Clock3, Link2, Loader2, Sparkles, User, Wand2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { previewVideo, startClipJob } from "./actions";
import { GenerationOptions } from "./generation-options";
import { DEFAULT_SETTINGS, type GenerationSettings } from "@/lib/generation-settings";
import type { VideoMetadata } from "@/lib/ytdlp";

const PREFS_LS_KEY = "aiClipperWatermark";

function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

export function ClipForm({
  hasProvider,
  musicTracks,
  hasEffects,
  cpuThreads,
}: {
  hasProvider: boolean;
  musicTracks: string[];
  hasEffects: boolean;
  cpuThreads: number;
}) {
  const [url, setUrl] = useState("");
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [settings, setSettings] = useState<GenerationSettings>(DEFAULT_SETTINGS);
  const [loading, startLoading] = useTransition();
  const [starting, startStarting] = useTransition();

  // Watermark (channel handle) and render intensity are machine/brand prefs that
  // stay the same every time — remember them across sessions. Loaded in an effect
  // (not the initializer) to avoid hydration drift.
  const skipFirstPersist = useRef(true);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(PREFS_LS_KEY);
      if (saved) {
        const p = JSON.parse(saved) as Partial<GenerationSettings>;
        setSettings((s) => ({
          ...s,
          watermark: typeof p.watermark === "string" ? p.watermark : s.watermark,
          watermarkPosition: p.watermarkPosition ?? s.watermarkPosition,
          watermarkSize: p.watermarkSize ?? s.watermarkSize,
          watermarkOpacity:
            typeof p.watermarkOpacity === "number" ? p.watermarkOpacity : s.watermarkOpacity,
          renderConcurrency:
            typeof p.renderConcurrency === "number" ? p.renderConcurrency : s.renderConcurrency,
        }));
      }
    } catch {
      /* ignore corrupt/unavailable storage */
    }
  }, []);
  useEffect(() => {
    if (skipFirstPersist.current) {
      skipFirstPersist.current = false;
      return;
    }
    try {
      localStorage.setItem(
        PREFS_LS_KEY,
        JSON.stringify({
          watermark: settings.watermark,
          watermarkPosition: settings.watermarkPosition,
          watermarkSize: settings.watermarkSize,
          watermarkOpacity: settings.watermarkOpacity,
          renderConcurrency: settings.renderConcurrency,
        }),
      );
    } catch {
      /* ignore */
    }
  }, [
    settings.watermark,
    settings.watermarkPosition,
    settings.watermarkSize,
    settings.watermarkOpacity,
    settings.renderConcurrency,
  ]);

  function onPreview(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    startLoading(async () => {
      const result = await previewVideo(url);
      if (result.ok) {
        setMetadata(result.metadata);
      } else {
        setMetadata(null);
        toast.error(result.message);
      }
    });
  }

  function onGenerate() {
    if (!metadata) return;
    startStarting(async () => {
      await startClipJob(metadata, settings);
    });
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <form onSubmit={onPreview} className="flex w-full flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Link2
            className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="url"
            inputMode="url"
            aria-label="YouTube video URL"
            placeholder="Paste a YouTube video or finished live-stream URL…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="h-12 pl-10 text-base shadow-soft"
          />
        </div>
        <Button type="submit" size="lg" className="h-12 px-6" disabled={loading || !url.trim()}>
          {loading ? (
            <Loader2 className="size-4.5 animate-spin" aria-hidden />
          ) : (
            <Sparkles className="size-4.5" aria-hidden />
          )}
          {loading ? "Reading video…" : "Preview"}
        </Button>
      </form>

      {metadata && (
        <Card className="overflow-hidden shadow-soft">
          <CardContent className="flex flex-col gap-5 p-5 sm:flex-row">
            {metadata.thumbnail && (
              <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg sm:w-64">
                <Image
                  src={metadata.thumbnail}
                  alt={`Thumbnail for ${metadata.title}`}
                  fill
                  sizes="(max-width: 640px) 100vw, 256px"
                  className="object-cover"
                  unoptimized
                />
                <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 text-xs font-medium tabular-nums text-white">
                  {formatDuration(metadata.duration)}
                </span>
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-start justify-between gap-2">
                <h2 className="line-clamp-2 text-lg font-semibold leading-snug">{metadata.title}</h2>
                <button
                  type="button"
                  aria-label="Clear preview"
                  onClick={() => setMetadata(null)}
                  className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
                {metadata.channel && (
                  <span className="flex items-center gap-1.5">
                    <User className="size-3.5" aria-hidden />
                    {metadata.channel}
                  </span>
                )}
                <span className="flex items-center gap-1.5 tabular-nums">
                  <Clock3 className="size-3.5" aria-hidden />
                  {formatDuration(metadata.duration)}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge variant="secondary">
                  <Captions className="size-3" aria-hidden />
                  {metadata.hasSubtitles ? "Captions available" : "Will transcribe with Whisper"}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {metadata && (
        <>
          <GenerationOptions value={settings} onChange={setSettings} musicTracks={musicTracks} hasEffects={hasEffects} cpuThreads={cpuThreads} />
          <div>
            <Button
              size="lg"
              onClick={onGenerate}
              disabled={starting || (!hasProvider && settings.clipFinder === "api")}
              className="w-full sm:w-auto"
            >
              {starting ? (
                <Loader2 className="size-4.5 animate-spin" aria-hidden />
              ) : (
                <Wand2 className="size-4.5" aria-hidden />
              )}
              {starting ? "Starting…" : "Generate clips"}
            </Button>
            {!hasProvider && settings.clipFinder === "api" && (
              <p className="mt-2 text-xs text-warning">
                Add an AI provider in Settings, or switch Clip finder to “Bring your own AI”.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
