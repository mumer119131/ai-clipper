"use client";

import Link from "next/link";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import type { GenerationPreset } from "@/lib/generation-presets";

export function PresetPicker({ presets, value, onChange, defaultLabel = "Custom settings" }: {
  presets: GenerationPreset[];
  value: string;
  onChange: (preset: GenerationPreset | null) => void;
  defaultLabel?: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <Label htmlFor={id}>Generation preset</Label>
        <Link href="/presets" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          {presets.length ? "Manage presets" : "Create a preset"}
        </Link>
      </div>
      <select id={id} value={value} onChange={(event) => onChange(presets.find(({ id }) => id === event.target.value) ?? null)}
        className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <option value="">{defaultLabel}</option>
        {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
      </select>
    </div>
  );
}
