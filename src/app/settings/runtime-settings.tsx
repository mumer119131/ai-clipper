"use client";
import { useState, useTransition, useId } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveRuntimeSettings } from "./runtime-actions";
export function RuntimeSettings({ initial, maxRenderers }: { initial: { downloadConcurrency: number; renderConcurrency: number }; maxRenderers: number }) {
  const [downloads, setDownloads] = useState(initial.downloadConcurrency);
  const [renders, setRenders] = useState(initial.renderConcurrency);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const id = useId();
  return <section className="mt-8 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby={`${id}-heading`}>
    <h2 id={`${id}-heading`} className="text-lg font-semibold">Processing capacity</h2>
    <p className="mt-2 text-sm text-muted-foreground">Control how many clips are downloaded and rendered at once. Applies across channels when the next batch starts.</p>
    <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); setError(""); start(async () => { try { const result = await saveRuntimeSettings(downloads, renders); if (result.ok) toast.success(result.message); else setError(result.message); } catch { setError("Could not save processing limits. Try again."); } }); }}>
      <div className="space-y-2"><Label htmlFor={`${id}-downloads`}>Simultaneous clip downloads</Label><Input id={`${id}-downloads`} type="number" required min={1} max={8} value={downloads} onChange={e => setDownloads(Number(e.target.value))} /><p className="text-xs text-muted-foreground">1–8 clips. Each download also uses parallel network connections.</p></div>
      <div className="space-y-2"><Label htmlFor={`${id}-renders`}>Simultaneous clip renders</Label><Input id={`${id}-renders`} type="number" required min={1} max={maxRenderers} value={renders} onChange={e => setRenders(Number(e.target.value))} /><p className="text-xs text-muted-foreground">Start with 1–2. Each renderer uses the frame-worker limit in its clip or preset, so higher values share CPU and memory.</p></div>
      {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}<Button className="w-fit" type="submit" disabled={pending}>{pending ? "Saving…" : "Save processing limits"}</Button>
    </form>
  </section>;
}
