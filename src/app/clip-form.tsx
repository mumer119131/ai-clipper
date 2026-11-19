"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { ArrowRight, Captions, Clock3, Link2, Loader2, Play, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn, formatDuration } from "@/lib/utils";
import { previewVideo, startClipJob } from "./actions";
import { GenerationOptions } from "./generation-options";
import { AutopilotForm, type AutopilotChannel } from "./autopilot-form";
import { PresetPicker } from "./preset-picker";
import type { GenerationPreset } from "@/lib/generation-presets";
import { DEFAULT_SETTINGS, parseSettings, type GenerationSettings } from "@/lib/generation-settings";
import type { VideoMetadata } from "@/lib/ytdlp";

const PREFS_LS_KEY = "aiClipperWatermark";

export function ClipForm({
  creatorChannelId,
  hasProvider,
  musicTracks,
  hasEffects,
  cpuThreads,
  illustration,
  autopilotChannel,
  presets,
  initialPreset,
}: {
  creatorChannelId: string;
  hasProvider: boolean;
  musicTracks: string[];
  hasEffects: boolean;
  cpuThreads: number;
  illustration: ReactNode;
  autopilotChannel: AutopilotChannel | null;
  presets: GenerationPreset[];
  initialPreset?: GenerationPreset;
}) {
  const [url, setUrl] = useState("");
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [hasPreviewed, setHasPreviewed] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [presetId, setPresetId] = useState(initialPreset?.id ?? "");
  const [settings, setSettings] = useState<GenerationSettings>(() => {
    // Generation options only render after a preview, so browser preferences
    // can load here without changing the server-rendered form.
    const clipFinder = hasProvider ? "api" : "self";
    if (initialPreset) return { ...initialPreset.settings, clipFinder: hasProvider ? initialPreset.settings.clipFinder : "self" };
    if (typeof window === "undefined") return { ...DEFAULT_SETTINGS, clipFinder };
    try {
      return { ...parseSettings(localStorage.getItem(PREFS_LS_KEY)), clipFinder };
    } catch {
      return { ...DEFAULT_SETTINGS, clipFinder };
    }
  });
  const [loading, startLoading] = useTransition();
  const [starting, startStarting] = useTransition();
  const previewRequest = useRef(0);

  // Remember watermark and render intensity across sessions.
  const skipFirstPersist = useRef(true);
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
    const submittedUrl = url.trim();
    if (!submittedUrl) return;
    const request = ++previewRequest.current;
    setMetadata(null);
    setPreviewError(null);
    startLoading(async () => {
      try {
        const result = await previewVideo(submittedUrl);
        if (request !== previewRequest.current) return;
        if (result.ok) {
          setMetadata(result.metadata);
          setHasPreviewed(true);
        } else {
          setPreviewError(result.message);
        }
      } catch {
        if (request === previewRequest.current) {
          setPreviewError("Could not preview the video. Try again.");
        }
      }
    });
  }

  function onGenerate() {
    if (!metadata?.hasSubtitles) return;
    startStarting(async () => {
      await startClipJob(creatorChannelId, metadata, settings);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <section
        aria-labelledby="import-heading"
        className={cn(
          "overflow-hidden rounded-3xl border border-border",
          hasPreviewed ? "bg-card p-4 sm:p-6" :
            "import-surface grid items-center gap-5 p-5 sm:p-8 lg:grid-cols-[minmax(0,1.13fr)_minmax(0,0.87fr)] xl:p-10",
        )}
      >
        <div className="min-w-0">
          {!hasPreviewed && <p className="eyebrow mb-4">Start with a video</p>}
          <h2 id="import-heading" className={hasPreviewed ? "text-2xl font-semibold tracking-tight" : "max-w-[17ch] text-3xl leading-[1.2] font-semibold tracking-[-0.045em] text-balance sm:text-4xl"}>
            {hasPreviewed ? "Create clips" : <>Long video.<br /><span className="text-primary">A whole new story.</span></>}
          </h2>
          {!hasPreviewed && (
            <p className="mt-4 max-w-[42ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              Drop a YouTube link. Find the moments worth sharing, give them your look, and publish in vertical.
            </p>
          )}
          <form onSubmit={onPreview} className={hasPreviewed ? "mt-4" : "mt-7 max-w-xl"} aria-busy={loading}>
            <Label htmlFor="youtube-url" className="mb-2.5">YouTube video URL</Label>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Link2 className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  id="youtube-url"
                  type="url"
                  inputMode="url"
                  aria-invalid={Boolean(previewError)}
                  aria-describedby={previewError ? "preview-error" : undefined}
                  placeholder="https://youtu.be/…"
                  value={url}
                  disabled={starting}
                  onChange={(e) => {
                    previewRequest.current++;
                    setUrl(e.target.value);
                    setMetadata(null);
                    setPreviewError(null);
                  }}
                  className="h-12 bg-background/80 pl-10 text-base dark:bg-background/80"
                />
              </div>
              <Button type="submit" size="lg" className="h-12 gap-2 px-4" disabled={loading || starting || !url.trim()}>
                {loading ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowRight aria-hidden />}
                {loading ? "Reading video…" : "Preview"}
              </Button>
            </div>
            {previewError && (
              <p id="preview-error" role="alert" className="mt-2.5 text-sm text-destructive">{previewError}</p>
            )}
          </form>
          <AutopilotForm channel={autopilotChannel} hasProvider={hasProvider} musicTracks={musicTracks} cpuThreads={cpuThreads} url={url} presets={presets} />
        </div>
        {!hasPreviewed && illustration}
      </section>

      {metadata && (
        <section aria-label="Video preview" className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4 sm:items-center sm:gap-4 sm:p-5">
          <div className="relative flex aspect-video w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted sm:w-44 sm:rounded-xl lg:w-52">
            {metadata.thumbnail ? (
              <Image
                src={metadata.thumbnail}
                alt=""
                fill
                sizes="(max-width: 639px) 80px, 208px"
                className="object-cover"
                unoptimized
              />
            ) : <Play className="size-6 text-muted-foreground" aria-hidden />}
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-start justify-between gap-2">
              <h2 className="line-clamp-2 text-base font-semibold leading-snug [overflow-wrap:anywhere] sm:text-lg">{metadata.title}</h2>
              <Button
                variant="ghost"
                size="icon"
                type="button"
                aria-label="Clear preview"
                onClick={() => setMetadata(null)}
                disabled={starting}
                className="-mt-1.5 min-h-11 min-w-11 text-muted-foreground"
              >
                <X className="size-4" aria-hidden />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
              {metadata.channel && <span>{metadata.channel}</span>}
              <span className="flex items-center gap-1.5 tabular-nums">
                <Clock3 className="size-3.5" aria-hidden />
                {formatDuration(metadata.duration)}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge className={metadata.hasSubtitles ? "bg-success/12 text-success" : "bg-warning/12 text-warning"}>
                <Captions className="size-3" aria-hidden />
                {metadata.hasSubtitles ? "Captions available" : "No captions available"}
              </Badge>
            </div>
            {!metadata.hasSubtitles && (
              <p className="mt-2 text-sm text-muted-foreground">
                AI Clipper needs YouTube captions to find clips. Try a video with captions.
              </p>
            )}
          </div>
        </section>
      )}

      {metadata?.hasSubtitles && (
        <section aria-labelledby="clip-settings" className="rounded-2xl border border-border bg-card p-4 sm:p-6">
          <h2 id="clip-settings" className="text-lg font-semibold tracking-tight">Clip settings</h2>
          <PresetPicker presets={presets} value={presetId} onChange={(preset) => {
            setPresetId(preset?.id ?? "");
            if (preset) setSettings({ ...preset.settings, clipFinder: hasProvider ? preset.settings.clipFinder : "self" });
          }} />
          <GenerationOptions value={settings} onChange={(next) => { setPresetId(""); setSettings({ ...next, presetName: "" }); }}
            hasProvider={hasProvider} musicTracks={musicTracks} hasEffects={hasEffects} cpuThreads={cpuThreads} sourceUrl={url} />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <p className="text-sm text-muted-foreground">
              {settings.clipFinder === "self" ? (
                <>Use your own AI, or <Link href="/settings#ai-providers" className="font-medium text-primary underline underline-offset-4">connect a provider</Link>.</>
              ) : "You’ll review suggested clips before rendering."}
            </p>
            <Button
              size="lg"
              onClick={onGenerate}
              disabled={starting || (!hasProvider && settings.clipFinder === "api")}
              className="min-h-11 w-full gap-2 px-4 sm:w-auto"
            >
              {starting ? (
                <Loader2 className="size-4.5 animate-spin" aria-hidden />
              ) : (
                <Sparkles className="size-4.5" aria-hidden />
              )}
              {starting ? "Starting…" : "Generate clips"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
