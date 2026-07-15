"use client";

import { Input } from "@/components/ui/input";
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
  WATERMARK_MAX_LEN,
  WATERMARK_OPACITY_BOUNDS,
  autoRenderConcurrency,
  type CaptionSize,
  type CaptionTemplate,
  type CropMode,
  type GenerationSettings,
  type WatermarkPosition,
} from "@/lib/generation-settings";
import { cn } from "@/lib/utils";

const TEMPLATES: { id: CaptionTemplate; name: string; description: string }[] = [
  { id: "bold", name: "Bold", description: "Uppercase karaoke, heavy outline" },
  { id: "boxed", name: "Boxed", description: "Words on a dark panel, accent highlight" },
  { id: "minimal", name: "Minimal", description: "Clean, subtle, no shouting" },
  { id: "pop", name: "Pop", description: "Active word highlighted, big & punchy" },
  { id: "neon", name: "Neon", description: "Glowing letters, high energy" },
  { id: "gradient", name: "Gradient", description: "Gradient-filled bold text" },
];

const SIZES: { id: CaptionSize; label: string }[] = [
  { id: "sm", label: "S" },
  { id: "md", label: "M" },
  { id: "lg", label: "L" },
];

const WATERMARK_CORNERS: { id: WatermarkPosition; label: string }[] = [
  { id: "top-left", label: "Top L" },
  { id: "top-right", label: "Top R" },
  { id: "bottom-left", label: "Bot L" },
  { id: "bottom-right", label: "Bot R" },
];

const CROP_STYLES: { id: CropMode; name: string; desc: string }[] = [
  { id: "face", name: "Face", desc: "Follow the speaker" },
  { id: "fill", name: "Fill", desc: "Crop to fill (center)" },
  { id: "blur", name: "Blur", desc: "Fit width, blurred bg" },
];

/** Base UI's Slider returns a number for a single thumb, an array for a range. */
function sliderValues(v: number | readonly number[]): number[] {
  return Array.isArray(v) ? [...v] : [v as number];
}

/** Miniature caption preview rendered with plain CSS, one per template. */
function TemplatePreview({ template }: { template: CaptionTemplate }) {
  const base = "flex h-16 w-full items-end justify-center rounded-md bg-gradient-to-b from-slate-700 to-slate-900 pb-2";
  if (template === "bold") {
    return (
      <div className={base} aria-hidden>
        <span className="text-[13px] font-black uppercase leading-none tracking-wide text-white [-webkit-text-stroke:0.6px_rgba(0,0,0,0.9)]">
          THIS <span className="text-primary">CHANGES</span> ALL
        </span>
      </div>
    );
  }
  if (template === "boxed") {
    return (
      <div className={base} aria-hidden>
        <span className="rounded bg-black/70 px-1.5 py-0.5 text-[12px] font-bold leading-none text-white">
          this <span className="rounded bg-primary px-1 text-white">changes</span> all
        </span>
      </div>
    );
  }
  if (template === "pop") {
    return (
      <div className={base} aria-hidden>
        <span className="text-[13px] font-black uppercase leading-none text-white [-webkit-text-stroke:0.6px_rgba(0,0,0,0.9)]">
          THIS <span className="rounded bg-primary px-1 text-white">CHANGES</span> ALL
        </span>
      </div>
    );
  }
  if (template === "neon") {
    return (
      <div className={base} aria-hidden>
        <span
          className="text-[13px] font-extrabold uppercase leading-none text-primary"
          style={{ textShadow: "0 0 5px currentColor, 0 0 11px currentColor" }}
        >
          THIS <span className="text-white">CHANGES</span> ALL
        </span>
      </div>
    );
  }
  if (template === "gradient") {
    return (
      <div className={base} aria-hidden>
        <span className="bg-gradient-to-b from-primary to-blue-600 bg-clip-text text-[13px] font-black uppercase leading-none text-transparent drop-shadow">
          THIS CHANGES ALL
        </span>
      </div>
    );
  }
  return (
    <div className={base} aria-hidden>
      <span className="text-[12px] font-semibold leading-none text-white/90 drop-shadow">
        this changes <span className="text-white/40">everything</span>
      </span>
    </div>
  );
}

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

      {/* Caption template */}
      <div className="grid gap-3">
        <Label className="font-medium">Caption style</Label>
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Caption style">
          {TEMPLATES.map((tpl) => {
            const selected = value.template === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange({ ...value, template: tpl.id })}
                className={cn(
                  "flex flex-col gap-2 rounded-lg border p-2.5 text-left transition-colors",
                  selected
                    ? "border-primary bg-primary/10 shadow-glow"
                    : "border-border bg-muted/30 hover:border-muted-foreground/40",
                )}
              >
                <TemplatePreview template={tpl.id} />
                <div>
                  <p className="text-sm font-medium">{tpl.name}</p>
                  <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                    {tpl.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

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

      {/* Crop style */}
      <div className="grid gap-2">
        <Label className="font-medium">Crop style</Label>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Crop style">
          {CROP_STYLES.map((c) => {
            const selected = value.cropMode === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange({ ...value, cropMode: c.id })}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  selected
                    ? "border-primary bg-primary/10 shadow-glow"
                    : "border-border bg-muted/30 hover:border-muted-foreground/40",
                )}
              >
                <p className="text-sm font-medium">{c.name}</p>
                <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{c.desc}</p>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          {value.cropMode === "blur"
            ? "Shows the full width with a blurred fill top & bottom — nothing cropped off the sides."
            : value.cropMode === "face"
              ? "Pans the vertical frame to keep the speaker centered (needs face detection)."
              : "Center-crops the sides to fill the vertical frame."}
        </p>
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

      {/* Caption size */}
      <div className="flex items-center justify-between">
        <Label className="font-medium">Caption size</Label>
        <div
          className="flex rounded-lg border border-border p-0.5"
          role="radiogroup"
          aria-label="Caption size"
        >
          {SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={value.captionSize === s.id}
              onClick={() => onChange({ ...value, captionSize: s.id })}
              className={cn(
                "flex size-9 items-center justify-center rounded-md text-sm font-medium transition-colors",
                value.captionSize === s.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Watermark */}
      <div className="grid gap-3">
        <div>
          <Label htmlFor="watermark" className="font-medium">
            Watermark
          </Label>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Your channel handle, burned small into every clip so re-uploaders can&apos;t easily
            claim it. Leave empty for none.
          </p>
        </div>
        <Input
          id="watermark"
          value={value.watermark}
          maxLength={WATERMARK_MAX_LEN}
          placeholder="@yourchannel"
          onChange={(e) => onChange({ ...value, watermark: e.target.value })}
        />

        {value.watermark.trim() && (
          <div className="grid gap-4 rounded-lg border border-border bg-muted/20 p-3">
            {/* Position */}
            <div className="flex items-center justify-between gap-3">
              <Label className="text-sm text-muted-foreground">Position</Label>
              <div
                className="grid grid-cols-2 gap-1 rounded-lg border border-border p-0.5"
                role="radiogroup"
                aria-label="Watermark position"
              >
                {WATERMARK_CORNERS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={value.watermarkPosition === c.id}
                    onClick={() => onChange({ ...value, watermarkPosition: c.id })}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                      value.watermarkPosition === c.id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Size */}
            <div className="flex items-center justify-between">
              <Label className="text-sm text-muted-foreground">Size</Label>
              <div
                className="flex rounded-lg border border-border p-0.5"
                role="radiogroup"
                aria-label="Watermark size"
              >
                {SIZES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={value.watermarkSize === s.id}
                    onClick={() => onChange({ ...value, watermarkSize: s.id })}
                    className={cn(
                      "flex size-8 items-center justify-center rounded-md text-sm font-medium transition-colors",
                      value.watermarkSize === s.id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Opacity */}
            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm text-muted-foreground">Opacity</Label>
                <span className="text-sm tabular-nums text-muted-foreground">
                  {Math.round(value.watermarkOpacity * 100)}%
                </span>
              </div>
              <Slider
                min={WATERMARK_OPACITY_BOUNDS.min}
                max={WATERMARK_OPACITY_BOUNDS.max}
                step={0.05}
                value={[value.watermarkOpacity]}
                onValueChange={(vals) =>
                  onChange({ ...value, watermarkOpacity: sliderValues(vals)[0] })
                }
                aria-label="Watermark opacity"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
