"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { ArrowUpRight, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_SETTINGS } from "@/lib/generation-settings";
import type { GenerationPreset } from "@/lib/generation-presets";
import { cn } from "@/lib/utils";
import { GenerationOptions } from "../generation-options";
import { deleteGenerationPreset, saveGenerationPreset } from "./actions";

function newDraft() {
  return { id: "", name: "", settings: DEFAULT_SETTINGS };
}

export function PresetLibrary({ presets, hasProvider, musicTracks, hasEffects, cpuThreads }: {
  presets: GenerationPreset[];
  hasProvider: boolean;
  musicTracks: string[];
  hasEffects: boolean;
  cpuThreads: number;
}) {
  const [rows, setRows] = useState(presets);
  const [draft, setDraft] = useState<GenerationPreset>(() => presets[0] ?? newDraft());
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const current = rows.find(({ id }) => id === draft.id);

  function select(preset: GenerationPreset) {
    setDraft(preset);
    setError("");
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      try {
        const result = await saveGenerationPreset(draft.id || null, draft.name, draft.settings);
        if (!result.ok) { setError(result.message); return; }
        const saved = result.preset;
        setRows((prev) => [...prev.filter(({ id }) => id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
        select(saved);
        toast.success("Preset saved.");
      } catch {
        setError("Could not save the preset. Try again.");
      }
    });
  }

  function remove() {
    if (!current) return;
    startTransition(async () => {
      try {
        await deleteGenerationPreset(current.id);
        const remaining = rows.filter(({ id }) => id !== current.id);
        setRows(remaining);
        select(remaining[0] ?? newDraft());
        setDeleteOpen(false);
        toast.success("Preset deleted.");
      } catch {
        toast.error("Could not delete the preset. Try again.");
      }
    });
  }

  return (
    <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(12rem,0.65fr)_minmax(0,2fr)]">
      <section aria-labelledby="saved-presets" className="min-w-0 rounded-2xl border border-border bg-card p-4 xl:sticky xl:top-24">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="saved-presets" className="text-base font-semibold">Saved presets</h2>
          <Button type="button" variant="outline" className="min-h-11" disabled={pending} onClick={() => select(newDraft())}>
            <Plus aria-hidden /> New
          </Button>
        </div>
        {rows.length ? (
          <ul className="mt-3 grid max-h-80 gap-1 overflow-y-auto p-0.5">
            {rows.map((preset) => (
              <li key={preset.id} className="min-w-0">
                <button type="button" aria-pressed={draft.id === preset.id} disabled={pending} onClick={() => select(preset)}
                  className={cn("min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm font-medium [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-ring",
                    draft.id === preset.id ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted")}>
                  <span className="block">{preset.name}</span>
                  <span className="mt-1 block text-xs font-normal capitalize text-muted-foreground">{preset.settings.opening.replaceAll("-", " ")} · {preset.settings.splitScreen ? "Facecam + gameplay" : preset.settings.cropMode + " crop"}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm text-muted-foreground">No presets saved yet.</p>}
      </section>

      <form onSubmit={save} className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{current ? "Edit preset" : "New preset"}</h2>
          {current && (
            <Link href={`/?preset=${current.id}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              Use preset <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
        <fieldset disabled={pending} className="mt-3 min-w-0">
          <div className="grid max-w-lg gap-2">
            <Label htmlFor="preset-name">Preset name</Label>
            <Input id="preset-name" required maxLength={60} className="h-11" value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })} aria-describedby={error ? "preset-error" : undefined} />
            {error && <p id="preset-error" role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <GenerationOptions value={draft.settings} onChange={(settings) => setDraft({ ...draft, settings })}
            hasProvider={hasProvider} musicTracks={musicTracks} hasEffects={hasEffects} cpuThreads={cpuThreads} editingPreset />
          <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-border pt-4">
            {current && (
              <Button type="button" variant="ghost" className="min-h-11 text-destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 aria-hidden /> Delete preset
              </Button>
            )}
            <Button type="submit" className="min-h-11" disabled={!draft.name.trim() || pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />} Save preset
            </Button>
          </div>
        </fieldset>
      </form>

      <Dialog open={deleteOpen} onOpenChange={(open) => { if (!pending) setDeleteOpen(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {current?.name}?</DialogTitle>
            <DialogDescription>Projects using this preset keep their saved settings.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>Cancel</DialogClose>
            <Button type="button" variant="destructive" disabled={pending} onClick={remove}>Delete preset</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
