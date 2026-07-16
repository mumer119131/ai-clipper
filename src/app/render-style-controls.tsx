"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  WATERMARK_MAX_LEN,
  WATERMARK_OPACITY_BOUNDS,
  type CaptionSize,
  type CaptionTemplate,
  type CropMode,
  type RenderStyle,
  type WatermarkPosition,
} from "@/lib/generation-settings";
import { sliderValues } from "@/lib/slider-values";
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

const CROP_STYLES: { id: CropMode; name: string; desc: string }[] = [
  { id: "face", name: "Face", desc: "Follow the speaker" },
  { id: "fill", name: "Fill", desc: "Crop to fill (center)" },
  { id: "blur", name: "Blur", desc: "Fit width, blurred bg" },
];

const WATERMARK_CORNERS: { id: WatermarkPosition; label: string }[] = [
  { id: "top-left", label: "Top L" },
  { id: "top-right", label: "Top R" },
  { id: "bottom-left", label: "Bot L" },
  { id: "bottom-right", label: "Bot R" },
];

/** Miniature caption preview rendered with plain CSS, one per template. */
export function TemplatePreview({ template }: { template: CaptionTemplate }) {
  const base =
    "flex h-16 w-full items-end justify-center rounded-md bg-gradient-to-b from-slate-700 to-slate-900 pb-2";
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

/**
 * The per-clip visual style controls (caption style, size, crop, watermark),
 * shared by the generate screen and the single-clip editor so they stay in sync.
 */
export function RenderStyleControls({
  value,
  onChange,
  musicTracks,
}: {
  value: RenderStyle;
  onChange: (patch: Partial<RenderStyle>) => void;
  musicTracks: string[];
}) {
  return (
    <div className="flex flex-col gap-6">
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
                onClick={() => onChange({ template: tpl.id })}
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

      {/* Caption size */}
      <div className="flex items-center justify-between">
        <Label className="font-medium">Caption size</Label>
        <div className="flex rounded-lg border border-border p-0.5" role="radiogroup" aria-label="Caption size">
          {SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={value.captionSize === s.id}
              onClick={() => onChange({ captionSize: s.id })}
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
                onClick={() => onChange({ cropMode: c.id })}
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

      {/* Background music */}
      <div className="grid gap-2">
        <Label htmlFor="rs-music" className="font-medium">
          Background music
        </Label>
        <Select value={value.music} onValueChange={(v) => onChange({ music: v ?? "none" })}>
          <SelectTrigger id="rs-music" className="w-full">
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

      {/* Watermark */}
      <div className="grid gap-3">
        <div>
          <Label htmlFor="watermark" className="font-medium">
            Watermark
          </Label>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Your channel handle, burned small into the clip so re-uploaders can&apos;t easily claim
            it. Leave empty for none.
          </p>
        </div>
        <Input
          id="watermark"
          value={value.watermark}
          maxLength={WATERMARK_MAX_LEN}
          placeholder="@yourchannel"
          onChange={(e) => onChange({ watermark: e.target.value })}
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
                    onClick={() => onChange({ watermarkPosition: c.id })}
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
              <div className="flex rounded-lg border border-border p-0.5" role="radiogroup" aria-label="Watermark size">
                {SIZES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={value.watermarkSize === s.id}
                    onClick={() => onChange({ watermarkSize: s.id })}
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
                onValueChange={(vals) => onChange({ watermarkOpacity: sliderValues(vals)[0] })}
                aria-label="Watermark opacity"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
