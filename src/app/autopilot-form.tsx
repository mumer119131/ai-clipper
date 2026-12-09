"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type AutopilotPreset } from "@/lib/autopilot";
import { AUTOPILOT_CLIP_LIMIT, COUNT_BOUNDS } from "@/lib/generation-settings";
import { saveAutopilotPreset, startAutopilot } from "./actions";
import { RenderStyleControls } from "./render-style-controls";
import { RenderConcurrencyControl } from "./render-concurrency-control";
import { PresetPicker } from "./preset-picker";
import { ManualReviewControl } from "./manual-review-control";
import type { GenerationPreset } from "@/lib/generation-presets";

export type AutopilotChannel = {
  id: string;
  creatorChannelId: string;
  title: string;
  preset: AutopilotPreset;
};

export function AutopilotForm({ channel, hasProvider, musicTracks, cpuThreads, url, presets }: {
  channel: AutopilotChannel | null;
  hasProvider: boolean;
  musicTracks: string[];
  cpuThreads: number;
  url: string;
  presets: GenerationPreset[];
}) {
  const [preset, setPreset] = useState(channel?.preset);
  const [postingTimes, setPostingTimes] = useState(channel?.preset.slots.join(", ") ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [presetId, setPresetId] = useState("");

  if (!channel || !hasProvider || !preset) {
    return (
      <div className="mt-5 rounded-xl border border-border bg-background/30 p-4 text-xs leading-relaxed text-muted-foreground">
        <p>Autopilot needs a connected YouTube channel and an AI provider.</p>
        <Link href="/settings" className="mt-1 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">Open Settings</Link>
      </div>
    );
  }

  function submit(save: boolean) {
    if (!channel || !preset) return;
    const configured = { ...preset, slots: postingTimes.split(",").map((slot) => slot.trim()).filter(Boolean) };
    setError(null);
    startTransition(async () => {
      const result = save
        ? await saveAutopilotPreset(channel.creatorChannelId, channel.id, configured)
        : await startAutopilot(url.trim(), channel.creatorChannelId, channel.id, configured);
      if (!result.ok) setError(result.message);
      else toast.success(result.message);
    });
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" className="min-h-11" onClick={() => submit(false)} disabled={pending || !url.trim()}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
          Start Autopilot
        </Button>
        <span className="text-xs text-muted-foreground">
          {channel.title} · {preset.mode === "private" ? "Private uploads" : "Scheduled publishing"}
        </span>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <details className="rounded-xl border border-border bg-card/60">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Autopilot preset</summary>
        <fieldset disabled={pending} className="space-y-4 border-t border-border p-4">
          <PresetPicker presets={presets} value={presetId} defaultLabel="Channel settings" onChange={(saved) => {
            setPresetId(saved?.id ?? "");
            setPreset({
              ...preset,
              settings: saved
                ? { ...saved.settings, clipFinder: "api", clipCount: saved.settings.clipCount === "auto" ? preset.settings.clipCount : saved.settings.clipCount }
                : channel.preset.settings,
            });
          }} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="autopilot-mode">YouTube delivery</Label>
              <select id="autopilot-mode" value={preset.mode} onChange={(event) => setPreset({
                ...preset, mode: event.target.value === "scheduled" ? "scheduled" : "private",
              })} className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm">
                <option value="private">Upload privately</option>
                <option value="scheduled">Schedule public releases</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="autopilot-count">Maximum clips per video</Label>
              <Input id="autopilot-count" type="number" min={COUNT_BOUNDS.min} max={AUTOPILOT_CLIP_LIMIT} value={preset.settings.clipCount}
                onChange={(event) => setPreset({ ...preset, settings: { ...preset.settings, clipCount: Number(event.target.value) } })} />
              <p className="text-xs text-muted-foreground">Up to {AUTOPILOT_CLIP_LIMIT} clips, subject to the minimum score.</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="autopilot-min-length">Minimum clip length (seconds)</Label>
              <Input id="autopilot-min-length" type="number" min={15} max={180} value={preset.settings.minLength}
                onChange={(event) => setPreset({ ...preset, settings: { ...preset.settings, minLength: Number(event.target.value) } })} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="autopilot-max-length">Maximum clip length (seconds)</Label>
              <Input id="autopilot-max-length" type="number" min={15} max={180} value={preset.settings.maxLength}
                onChange={(event) => setPreset({ ...preset, settings: { ...preset.settings, maxLength: Number(event.target.value) } })} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="autopilot-score">Minimum AI score</Label>
              <Input id="autopilot-score" type="number" min={0} max={100} value={preset.minimumScore}
                onChange={(event) => setPreset({ ...preset, minimumScore: Number(event.target.value) })} />
            </div>
            {preset.mode === "scheduled" && (
              <div className="grid gap-2">
                <Label htmlFor="autopilot-slots">Daily posting times (PKT)</Label>
                <Input id="autopilot-slots" value={postingTimes} placeholder="13:00, 17:00, 20:30"
                  onChange={(event) => setPostingTimes(event.target.value)} />
              </div>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={preset.madeForKids}
              onChange={(event) => setPreset({ ...preset, madeForKids: event.target.checked })} />
            Mark uploads as made for kids
          </label>
          <ManualReviewControl checked={preset.settings.skipManualReview}
            onChange={(skipManualReview) => setPreset({ ...preset, settings: { ...preset.settings, skipManualReview } })} />
          <RenderConcurrencyControl
            value={preset.settings.renderConcurrency}
            onChange={(renderConcurrency) => setPreset({ ...preset, settings: { ...preset.settings, renderConcurrency } })}
            cpuThreads={cpuThreads}
            disabled={pending}
          />
          <RenderStyleControls value={preset.settings} musicTracks={musicTracks} sourceUrl={url}
            onChange={(patch) => setPreset({ ...preset, settings: { ...preset.settings, ...patch } })} />
          <Button type="button" variant="secondary" onClick={() => submit(true)}>Save preset</Button>
        </fieldset>
      </details>
    </div>
  );
}
