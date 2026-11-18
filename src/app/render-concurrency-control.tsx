"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { RENDER_CONCURRENCY_MAX } from "@/lib/generation-settings";
import { sliderValues } from "@/lib/slider-values";

export function RenderConcurrencyControl({ value, onChange, cpuThreads, disabled }: {
  value: number;
  onChange: (threads: number) => void;
  cpuThreads: number;
  disabled?: boolean;
}) {
  const max = Math.max(1, Math.min(cpuThreads, RENDER_CONCURRENCY_MAX));
  const auto = value < 1;
  const workers = auto ? Math.min(max, 4) : Math.min(value, max);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Label className="font-medium">Render threads</Label>
        <span className="text-sm tabular-nums text-muted-foreground">
          {auto ? "Auto" : `${workers} / ${cpuThreads}`}
        </span>
      </div>
      {max > 1 && (
        <Slider
          min={1}
          max={max}
          step={1}
          value={[Math.min(workers, max)]}
          disabled={disabled}
          onValueChange={(values) => onChange(sliderValues(values)[0])}
          aria-label="Render threads"
        />
      )}
      <p className="text-xs text-muted-foreground">
        Workers per clip. Auto chooses a limit for the active renderer.{" "}
        {!auto && (
          <button
            type="button"
            className="underline hover:text-foreground"
            disabled={disabled}
            onClick={() => onChange(0)}
          >
            Reset to Auto
          </button>
        )}
      </p>
    </div>
  );
}
