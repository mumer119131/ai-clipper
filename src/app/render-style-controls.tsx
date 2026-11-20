"use client";

import { SubscribeControls } from "./subscribe-controls";
import { useId, type ReactNode } from "react";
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
  WATERMARK_MAX_LEN,
  WATERMARK_OPACITY_BOUNDS,
  TITLE_FONT_SIZE,
  resolveTitlePlacement,
  TITLE_POSITIONS,
  OPENING_MODES,
  type CaptionSize,
  type CaptionTemplate,
  type CropMode,
  type RenderStyle,
  type OpeningMode,
  type WatermarkPosition,
} from "@/lib/generation-settings";
import { sliderValues } from "@/lib/slider-values";
import { CLIP_FONTS, type ClipFont } from "@/lib/clip-fonts";
import { coldOpenWindow, hasColdOpen, hasNarration, type OpeningSuggestion } from "@/lib/opening";
import { NarrationVoicePicker } from "./narration-voice-picker";
import { SplitScreenEditor } from "./videos/[id]/split-screen-editor";
import { DEFAULT_SPLIT_SCREEN } from "@/lib/split-screen";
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

const OPENINGS: Record<OpeningMode, { label: string; description: string }> = {
  direct: { label: "Start on the action", description: "Play from the clip’s current start with its original sound." },
  "cold-open": { label: "Cold open", description: "Show a short moment from later in the clip, then return to the beginning." },
  "cold-open-narration": { label: "Cold open + narration", description: "Play the teaser, narrate the hook, then start the full clip." },
  narration: { label: "Narration", description: "Play a spoken hook with subtitles before the clip. Split-screen footage plays in grayscale and slow motion." },
};

const CROP_STYLES: { id: CropMode; name: string; desc: string }[] = [
  { id: "face", name: "Face", desc: "Track facial movement" },
  { id: "fill", name: "Fill", desc: "Crop to fill (center)" },
  { id: "blur", name: "Blur", desc: "Fit width, blurred bg" },
  { id: "manual", name: "Manual", desc: "Set the horizontal crop" },
];

const WATERMARK_CORNERS: { id: WatermarkPosition; label: string }[] = [
  { id: "top-left", label: "Top L" },
  { id: "top-right", label: "Top R" },
  { id: "bottom-left", label: "Bot L" },
  { id: "bottom-right", label: "Bot R" },
];

/** Miniature caption preview rendered with plain CSS, one per template. */
function TemplatePreview({ template, color, highlight }: { template: CaptionTemplate; color: string; highlight: string }) {
  const base =
    "flex h-16 w-full items-end justify-center rounded-md bg-gradient-to-b from-slate-700 to-slate-900 pb-2";
  if (template === "bold") {
    return (
      <div className={base} aria-hidden>
        <span className="text-[13px] font-black uppercase leading-none tracking-wide [-webkit-text-stroke:0.6px_rgba(0,0,0,0.9)]" style={{ color }}>
          THIS <span style={{ color: highlight }}>CHANGES</span> ALL
        </span>
      </div>
    );
  }
  if (template === "boxed") {
    return (
      <div className={base} aria-hidden>
        <span className="rounded bg-black/70 px-1.5 py-0.5 text-[12px] font-bold leading-none" style={{ color }}>
          this <span className="rounded px-1" style={{ background: highlight }}>changes</span> all
        </span>
      </div>
    );
  }
  if (template === "pop") {
    return (
      <div className={base} aria-hidden>
        <span className="text-[13px] font-black uppercase leading-none [-webkit-text-stroke:0.6px_rgba(0,0,0,0.9)]" style={{ color }}>
          THIS <span className="rounded px-1" style={{ background: highlight }}>CHANGES</span> ALL
        </span>
      </div>
    );
  }
  if (template === "neon") {
    return (
      <div className={base} aria-hidden>
        <span
          className="text-[13px] font-extrabold uppercase leading-none"
          style={{ color: highlight, textShadow: "0 0 5px currentColor, 0 0 11px currentColor" }}
        >
          THIS <span style={{ color }}>CHANGES</span> ALL
        </span>
      </div>
    );
  }
  if (template === "gradient") {
    return (
      <div className={base} aria-hidden>
        <span className="bg-clip-text text-[13px] font-black uppercase leading-none text-transparent drop-shadow" style={{ backgroundImage: `linear-gradient(${color}, ${highlight})` }}>
          THIS CHANGES ALL
        </span>
      </div>
    );
  }
  return (
    <div className={base} aria-hidden>
      <span className="text-[12px] font-semibold leading-none drop-shadow" style={{ color }}>
        this <span style={{ color: highlight }}>changes</span> <span className="opacity-45">everything</span>
      </span>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2.5">
        <Input id={id} type="color" className="h-11 w-14 cursor-pointer p-1.5" value={value} onChange={(event) => onChange(event.currentTarget.value.toUpperCase())} />
        <span className="font-mono text-xs text-muted-foreground">{value}</span>
      </div>
    </div>
  );
}

function FontField({ label, value, onChange }: { label: string; value: ClipFont; onChange: (font: ClipFont) => void }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select<ClipFont> value={value}
        items={Object.entries(CLIP_FONTS).map(([key, font]) => ({ value: key as ClipFont, label: font.family }))}
        onValueChange={(font) => { if (font) onChange(font); }}>
        <SelectTrigger id={id} className="w-full data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(CLIP_FONTS).map(([key, font]) => (
            <SelectItem key={key} value={key}>{font.family}</SelectItem>
          ))}
        </SelectContent>
      </Select>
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
  splitEditor,
  splitEnabled,
  clipDuration,
  openingPreview,
  openingSuggestion,
  sourceUrl,
}: {
  value: RenderStyle;
  onChange: (patch: Partial<RenderStyle>) => void;
  musicTracks: string[];
  splitEditor?: ReactNode;
  splitEnabled?: boolean;
  clipDuration?: number;
  openingPreview?: ReactNode;
  openingSuggestion?: OpeningSuggestion | null;
  sourceUrl?: string;
}) {
  const titleToggleId = useId();
  const openingHelpId = useId();
  const isSplit = splitEnabled ?? Boolean(value.splitScreen);
  const previewSplit = isSplit ? value.splitScreen ?? DEFAULT_SPLIT_SCREEN : null;
  const titlePlacement = resolveTitlePlacement(value.titlePosition, previewSplit);
  const seamPercent = resolveTitlePlacement("seam", previewSplit).percent;
  const cold = clipDuration && hasColdOpen(value.opening)
    ? coldOpenWindow(clipDuration, value.coldOpenStart ?? openingSuggestion?.start ?? null,
      value.coldOpenLength ?? openingSuggestion?.length ?? null) : null;
  return (
    <div className="flex flex-col gap-6">
      <fieldset className="rounded-xl border border-border p-4">
        <legend className="px-1 text-sm font-medium">Edit options</legend>
        <div className="grid gap-3">
          <Label>Opening</Label>
          <div role="group" aria-label="Opening" aria-describedby={openingHelpId} className="grid grid-cols-2 gap-2">
            {OPENING_MODES.map((opening) => (
              <button type="button" key={opening} aria-pressed={value.opening === opening}
                onClick={() => onChange({ opening })}
                className={cn("min-h-11 rounded-lg border px-2 text-sm font-medium",
                  value.opening === opening ? "border-primary bg-primary/10" : "border-border hover:bg-muted")}>
                {OPENINGS[opening].label}
              </button>
            ))}
          </div>
          <p id={openingHelpId} className="text-xs text-muted-foreground">{OPENINGS[value.opening].description}</p>
          {hasNarration(value.opening) && <NarrationVoicePicker value={value.narrationVoice} onChange={(narrationVoice) => onChange({ narrationVoice })} />}
          {cold && cold.lastStart > 0 && (
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label>Teaser range</Label>
                <span className="text-sm tabular-nums">{cold.start.toFixed(1)}–{(cold.start + cold.length).toFixed(1)}s</span>
              </div>
              <Slider min={0} max={clipDuration!} step={0.1} minStepsBetweenValues={10}
                value={[cold.start, cold.start + cold.length]} aria-label="Teaser start and end in seconds"
                onValueChange={(positions) => {
                  const [start, end] = sliderValues(positions);
                  onChange({ coldOpenStart: start, coldOpenLength: Math.min(12, Math.max(1, end - start)) });
                }} />
              {openingSuggestion && value.coldOpenStart === null && value.coldOpenLength === null && (
                <p className="text-xs text-muted-foreground">Suggested phrase · “{openingSuggestion.text}”</p>
              )}
              {(value.coldOpenStart !== null || value.coldOpenLength !== null) && (
                <button type="button" className="min-h-11 justify-self-start text-xs text-muted-foreground underline"
                  onClick={() => onChange({ coldOpenStart: null, coldOpenLength: null })}>Use suggested phrase</button>
              )}
            </div>
          )}
          {openingPreview}
        </div>
        {splitEditor || <SplitScreenEditor key={sourceUrl || "preset"} sourceUrl={sourceUrl} enabled={Boolean(value.splitScreen)} value={value.splitScreen}
          onEnabled={(enabled) => onChange({ splitScreen: enabled ? { ...DEFAULT_SPLIT_SCREEN, facecam: { ...DEFAULT_SPLIT_SCREEN.facecam } } : null })}
          onChange={(splitScreen) => onChange({ splitScreen })} />}
      </fieldset>
      {/* Caption template */}
      <div className="grid gap-3">
        <FontField label="Caption font" value={value.captionFont} onChange={(captionFont) => onChange({ captionFont })} />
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
                style={{ fontFamily: `"Clip ${CLIP_FONTS[value.captionFont].family}", sans-serif` }}
                className={cn(
                  "flex flex-col gap-2 rounded-lg border p-2.5 text-left transition-colors",
                  selected
                    ? "border-primary bg-primary/10 shadow-glow"
                    : "border-border bg-muted/30 hover:border-muted-foreground/40",
                )}
              >
                <TemplatePreview template={tpl.id} color={value.captionColor} highlight={value.captionHighlight} />
                <div className="font-sans">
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

      <div className="grid grid-cols-2 gap-4">
        <ColorField label="Caption text" value={value.captionColor} onChange={(captionColor) => onChange({ captionColor })} />
        <ColorField label="Active word" value={value.captionHighlight} onChange={(captionHighlight) => onChange({ captionHighlight })} />
      </div>

      <fieldset className="grid gap-4 rounded-xl border border-border p-4">
        <legend className="px-1 text-sm font-medium">Title banner</legend>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={titleToggleId}>Show title throughout clip</Label>
          <Switch id={titleToggleId} checked={value.showTitle} onCheckedChange={(showTitle) => onChange({ showTitle })} />
        </div>
        {value.showTitle && (
          <>
            <FontField label="Title font" value={value.titleFont} onChange={(titleFont) => onChange({ titleFont })} />
            <div className="grid grid-cols-2 gap-4">
              <ColorField label="Title text" value={value.titleColor} onChange={(titleColor) => onChange({ titleColor })} />
              <ColorField label="Title background" value={value.titleBackground} onChange={(titleBackground) => onChange({ titleBackground })} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>Title size</Label>
              <div className="flex rounded-lg border border-border p-0.5" role="group" aria-label="Title size">
                {SIZES.map((size) => (
                  <button
                    key={size.id}
                    type="button"
                    aria-label={{ sm: "Small", md: "Medium", lg: "Large" }[size.id]}
                    aria-pressed={value.titleSize === size.id}
                    onClick={() => onChange({ titleSize: size.id })}
                    className={cn("size-11 rounded-md text-sm font-medium transition-colors",
                      value.titleSize === size.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
                  >
                    {size.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Title position</Label>
              <div className={cn("grid gap-2", isSplit || value.titlePosition === "seam" ? "grid-cols-2" : "grid-cols-3")} role="group" aria-label="Title position">
                {TITLE_POSITIONS.filter(position => position !== "seam" || isSplit || value.titlePosition === "seam").map((position) => (
                  <button key={position} type="button" aria-pressed={value.titlePosition === position}
                    onClick={() => onChange({ titlePosition: position })}
                    className={cn("min-h-11 rounded-lg border px-2 text-sm font-medium capitalize",
                      value.titlePosition === position ? "border-primary bg-primary/10" : "border-border hover:bg-muted")}>
                    {position === "seam" ? "Between panels" : position}
                  </button>
                ))}
              </div>
              <div className="relative mx-auto aspect-[9/16] w-32 overflow-hidden rounded-lg bg-gradient-to-b from-slate-700 to-slate-900"
                role="img" aria-label={`Title banner preview, ${value.titlePosition === "seam" ? "between panels" : value.titlePosition}`}>
                {previewSplit && <><span className="absolute inset-x-0 top-0 flex items-center justify-center bg-primary/15 text-[9px] text-foreground" style={{ height: `${seamPercent}%` }}>{previewSplit.gameplayOnTop ? "Gameplay" : "Facecam"}</span><span className="absolute inset-x-0 bottom-0 flex items-center justify-center border-t border-dashed border-primary/60 text-[9px] text-foreground" style={{ height: `${100 - seamPercent}%` }}>{previewSplit.gameplayOnTop ? "Facecam" : "Gameplay"}</span></>}
                <span aria-hidden="true" className="absolute inset-x-2 rounded-md px-1 py-1 text-center font-bold leading-tight"
                  style={{ top: `${titlePlacement.percent}%`, transform: `translateY(${titlePlacement.offset}%)`,
                    color: value.titleColor, background: value.titleBackground,
                    fontFamily: `"Clip ${CLIP_FONTS[value.titleFont].family}", sans-serif`, fontSize: TITLE_FONT_SIZE[value.titleSize] / 5 }}>
                  Watch what happens next
                </span>
              </div>
              {value.titlePosition === "seam" && <p className="text-xs leading-relaxed text-muted-foreground">{isSplit ? "Centers the title across the join, with half over each panel. Follows the panels when you swap them." : "Enable Facecam + gameplay to place the title across the join. Otherwise it appears in the middle."}</p>}
            </div>
          </>
        )}
      </fieldset>

      {/* Crop style */}
      {!(splitEnabled ?? Boolean(value.splitScreen)) && <div className="grid gap-2">
        <Label className="font-medium">Crop style</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Crop style">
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
              ? "Follows facial movement. Fits the full width when tracking is uncertain."
              : value.cropMode === "manual"
                ? "Choose which part of the frame stays in view."
                : "Center-crops the sides to fill the vertical frame."}
        </p>
        {value.cropMode === "manual" && (
          <div className="grid gap-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Left</span><span>{Math.round(value.cropFocus * 100)}%</span><span>Right</span>
            </div>
            <Slider
              min={0}
              max={1}
              step={0.01}
              value={[value.cropFocus]}
              onValueChange={(vals) => onChange({ cropFocus: sliderValues(vals)[0] })}
              aria-label="Horizontal crop position"
            />
          </div>
        )}
      </div>}

      <SubscribeControls value={value} onChange={onChange} />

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
