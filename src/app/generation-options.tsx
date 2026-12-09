"use client";

import { Input } from "@/components/ui/input";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ChevronDown, ClipboardList, SlidersHorizontal, Sparkles } from "lucide-react";
import {
  COUNT_BOUNDS,
  LENGTH_BOUNDS,
  type GenerationSettings,
} from "@/lib/generation-settings";
import { sliderValues } from "@/lib/slider-values";
import { RenderStyleControls } from "./render-style-controls";
import { RenderConcurrencyControl } from "./render-concurrency-control";
import { ManualReviewControl } from "./manual-review-control";

export function GenerationOptions({
  value,
  onChange,
  hasProvider,
  musicTracks,
  hasEffects,
  cpuThreads,
  editingPreset = false,
  sourceUrl,
}: {
  value: GenerationSettings;
  onChange: (next: GenerationSettings) => void;
  hasProvider: boolean;
  musicTracks: string[];
  hasEffects: boolean;
  cpuThreads: number;
  editingPreset?: boolean;
  sourceUrl?: string;
}) {
  const streamerId = useId();
  const auto = value.clipCount === "auto";

  return (
    <div className="mt-5 flex flex-col gap-6">
      <div className="grid gap-2"><Label htmlFor={streamerId}>Streamer name (optional)</Label><Input id={streamerId} value={value.streamerName} maxLength={100} placeholder="Use the channel default, or enter a streamer" onChange={event => onChange({ ...value, streamerName: event.target.value })} /><p className="text-xs text-muted-foreground">Helps distinguish the streamer from game characters and other voices. Uncertain speakers stay unattributed.</p></div>
      {/* Clip finder mode */}
      <fieldset className="min-w-0">
        <legend className="mb-2.5 text-sm font-medium">How should we find clips?</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {[
            { id: "api" as const, name: "Automatic", desc: hasProvider ? "Uses your default AI provider" : "Requires a provider in Settings", icon: Sparkles },
            { id: "self" as const, name: "Bring your own AI", desc: "Copy a prompt and paste the results back", icon: ClipboardList },
          ].map((mode) => {
            const Icon = mode.icon;
            return (
              <label key={mode.id} className="min-w-0">
                <input
                  className="peer sr-only"
                  type="radio"
                  name="clip-finder"
                  value={mode.id}
                  checked={value.clipFinder === mode.id}
                  disabled={mode.id === "api" && !hasProvider && !editingPreset}
                  onChange={() => onChange({ ...value, clipFinder: mode.id })}
                />
                <span className="flex min-h-[72px] cursor-pointer items-center gap-3 rounded-xl border border-border bg-background/35 p-3 transition-colors hover:border-input peer-checked:border-primary/70 peer-checked:bg-primary/10 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:cursor-default peer-disabled:bg-muted/40 peer-disabled:text-muted-foreground">
                  <Icon className="size-4 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{mode.name}</span>
                    <span className="mt-1 block text-xs leading-snug text-muted-foreground">{mode.desc}</span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2 sm:gap-6">
        {/* Clip length */}
        <div className="grid gap-3">
          <div className="flex items-baseline justify-between">
            <Label className="font-medium">Clip length</Label>
            <span className="text-sm tabular-nums text-muted-foreground">
              {value.minLength}s – {value.maxLength}s
            </span>
          </div>
          <Slider
            min={LENGTH_BOUNDS.min}
            max={LENGTH_BOUNDS.max}
            step={5}
            value={[value.minLength, value.maxLength]}
            onValueChange={(vals) => {
              const [min, max] = sliderValues(vals);
              onChange({ ...value, minLength: Math.min(min, max), maxLength: Math.max(min, max) });
            }}
            aria-label="Clip length range in seconds"
          />
        </div>

        {/* Clip count */}
        <div className="grid gap-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="auto-count" className="font-medium">
              Number of clips
            </Label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Let AI decide</span>
              <Switch
                id="auto-count"
                checked={auto}
                onCheckedChange={(checked) =>
                  onChange({ ...value, clipCount: checked ? "auto" : 4 })
                }
              />
            </div>
          </div>
          {!auto && (
            <div className="flex items-center gap-4">
              <Slider
                min={COUNT_BOUNDS.min}
                max={COUNT_BOUNDS.max}
                step={1}
                value={[value.clipCount as number]}
                onValueChange={(vals) => onChange({ ...value, clipCount: sliderValues(vals)[0] })}
                aria-label="Number of clips"
                className="flex-1"
              />
              <span className="w-8 text-right text-sm font-medium tabular-nums">
                {value.clipCount}
              </span>
            </div>
          )}
        </div>
      </div>

      <ManualReviewControl checked={value.skipManualReview}
        onChange={(skipManualReview) => onChange({ ...value, skipManualReview })} />

      <details open={editingPreset || undefined} className="group rounded-xl border border-border bg-background/35">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium transition-colors hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden />
          Style and render options
          <ChevronDown className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="flex flex-col gap-6 border-t border-border p-4 sm:p-5">
          {/* Visual style + music (caption / crop / music / watermark) — shared with the clip editor */}
          <RenderStyleControls
            value={value}
            onChange={(patch) => onChange({ ...value, ...patch })}
            musicTracks={musicTracks}
            sourceUrl={sourceUrl}
          />

          {/* Sound effects */}
          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="sound-effects" className="font-medium">
                AI sound effects
              </Label>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {hasEffects
                  ? "The AI drops effects on punchlines and big moments."
                  : "Add effect files to storage/effects/ to enable."}
              </p>
            </div>
            <Switch
              id="sound-effects"
              checked={value.soundEffects && hasEffects}
              disabled={!hasEffects}
              onCheckedChange={(v) => onChange({ ...value, soundEffects: v })}
            />
          </div>

          <RenderConcurrencyControl
            value={value.renderConcurrency}
            onChange={(renderConcurrency) => onChange({ ...value, renderConcurrency })}
            cpuThreads={cpuThreads}
          />
        </div>
      </details>
    </div>
  );
}
