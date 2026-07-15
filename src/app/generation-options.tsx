"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  COUNT_BOUNDS,
  LENGTH_BOUNDS,
  autoRenderConcurrency,
  type GenerationSettings,
} from "@/lib/generation-settings";
import { sliderValues } from "@/lib/slider-values";
import { cn } from "@/lib/utils";
import { RenderStyleControls } from "./render-style-controls";

export function GenerationOptions({
  value,
  onChange,
  musicTracks,
  hasEffects,
  cpuThreads,
}: {
  value: GenerationSettings;
  onChange: (next: GenerationSettings) => void;
  musicTracks: string[];
  hasEffects: boolean;
  cpuThreads: number;
}) {
  const auto = value.clipCount === "auto";

  // Render intensity: 0 = auto (machine-based). Show the effective worker count.
  const autoWorkers = autoRenderConcurrency(cpuThreads);
  const concurrencyIsAuto = value.renderConcurrency < 1;
  const effectiveWorkers = concurrencyIsAuto
    ? autoWorkers
    : Math.min(value.renderConcurrency, cpuThreads);

  return (
    <div className="flex flex-col gap-6 rounded-xl border border-border bg-card/60 p-5 shadow-soft">
      {/* Clip finder mode */}
      <div className="grid gap-2">
        <Label className="font-medium">Clip finder</Label>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Clip finder mode">
          {[
            { id: "api" as const, name: "Automatic", desc: "Uses your configured AI provider" },
            { id: "self" as const, name: "Bring your own AI", desc: "Paste into ChatGPT/Claude — no cost" },
          ].map((mode) => {
            const selected = value.clipFinder === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange({ ...value, clipFinder: mode.id })}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  selected
                    ? "border-primary bg-primary/10 shadow-glow"
                    : "border-border bg-muted/30 hover:border-muted-foreground/40",
                )}
              >
                <p className="text-sm font-medium">{mode.name}</p>
                <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{mode.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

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
        <p className="text-xs text-muted-foreground">
          The AI aims for complete thoughts inside this window.
        </p>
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
        {auto && (
          <p className="text-xs text-muted-foreground">
            The AI picks every genuinely strong moment — more from longer videos.
          </p>
        )}
      </div>

      {/* Visual style (caption / crop / watermark) — shared with the clip editor */}
      <RenderStyleControls value={value} onChange={(patch) => onChange({ ...value, ...patch })} />

      {/* Background music */}
      <div className="grid gap-2">
        <Label htmlFor="music" className="font-medium">
          Background music
        </Label>
        <Select value={value.music} onValueChange={(v) => onChange({ ...value, music: v ?? "none" })}>
          <SelectTrigger id="music" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No music</SelectItem>
            <SelectItem value="random" disabled={musicTracks.length === 0}>
              Random track
            </SelectItem>
            {musicTracks.map((track) => (
              <SelectItem key={track} value={track}>
                {track}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {musicTracks.length === 0
            ? "Drop .mp3 / .m4a files into storage/music/ to enable music."
            : "Mixed as a quiet bed, auto-ducked under the speech."}
        </p>
      </div>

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

      {/* Render intensity (CPU) */}
      <div className="grid gap-3">
        <div className="flex items-center justify-between">
          <Label className="font-medium">Render intensity</Label>
          <span className="text-sm tabular-nums text-muted-foreground">
            {effectiveWorkers} / {cpuThreads} threads{concurrencyIsAuto ? " · auto" : ""}
          </span>
        </div>
        <Slider
          min={1}
          max={Math.max(1, cpuThreads)}
          step={1}
          value={[effectiveWorkers]}
          onValueChange={(vals) =>
            onChange({ ...value, renderConcurrency: sliderValues(vals)[0] })
          }
          aria-label="Render intensity (parallel CPU workers)"
        />
        <p className="text-xs text-muted-foreground">
          Parallel CPU workers per render — fewer runs cooler &amp; slower (clips already render
          one at a time).{" "}
          {concurrencyIsAuto ? (
            <>Auto uses {autoWorkers} to keep the machine cool.</>
          ) : (
            <button
              type="button"
              className="underline hover:text-foreground"
              onClick={() => onChange({ ...value, renderConcurrency: 0 })}
            >
              Reset to auto
            </button>
          )}
        </p>
      </div>
    </div>
  );
}
