"use client";

import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function ManualReviewControl({ checked, onChange }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <div>
        <Label htmlFor={id}>Skip manual export review</Label>
        <p id={id + "-hint"} className="mt-1 text-xs text-muted-foreground">
          Exports with quality warnings can publish. Technical failures still block uploads.
        </p>
      </div>
      <Switch id={id} aria-describedby={id + "-hint"} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
