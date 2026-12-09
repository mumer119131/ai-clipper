"use client";
import { useState, useTransition } from "react";
import { CalendarClock, Send, Loader2, MonitorPlay, Camera, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { getPublishingPlan, publishExportBatch } from "./publishing-actions";
import type { PublishingPlatform } from "@/lib/publishing-plan";

type Plan = Extract<Awaited<ReturnType<typeof getPublishingPlan>>, { ok: true }>;
export function PublishExports({ videoId, clipIds, onChanged, single = false }: { videoId: string; clipIds: string[]; onChanged: () => Promise<void>; single?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"now" | "schedule">("now");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [selected, setSelected] = useState<PublishingPlatform[]>([]);
  const [consent, setConsent] = useState(false);
  const [aiGenerated, setAiGenerated] = useState(false);
  const [error, setError] = useState("");
  const [failures, setFailures] = useState<string[]>([]);
  const [pending, start] = useTransition();
  function show(nextMode: "now" | "schedule", keepSelection = false) {
    setMode(nextMode); setOpen(true); setPlan(null); setError(""); setFailures([]); setConsent(false);
    start(async () => { try { const result = await getPublishingPlan(videoId, clipIds, nextMode); if (!result.ok) setError(result.message); else { setPlan(result); setSelected(previous => result.destinations.filter(d => d.id && d.count > 0 && (!keepSelection || previous.includes(d.platform))).map(d => d.platform)); } } catch { setError("Could not load destinations. Try again."); } });
  }
  const targets = plan?.destinations.filter(d => selected.includes(d.platform) && d.id && d.count > 0) ?? [];
  const total = targets.reduce((sum, d) => sum + d.count, 0);
  const held = targets.reduce((sum, d) => sum + d.heldForReview, 0);
  const hasMeta = targets.some(d => d.platform !== "youtube");
  return <>
    <div className={single ? "mt-3" : "ml-auto flex flex-wrap gap-2"}>
      <Button type="button" className={single ? "w-full" : ""} disabled={!clipIds.length} onClick={() => show("now")}><Send aria-hidden />{single ? "Publish" : "Publish all"}</Button>
      {!single && <Button type="button" variant="outline" disabled={!clipIds.length} onClick={() => show("schedule")}><CalendarClock aria-hidden />Schedule all</Button>}
    </div>
    <Dialog open={open} onOpenChange={next => { if (!pending) setOpen(next); }}><DialogContent className="sm:max-w-xl" showCloseButton={!pending}>
      <DialogHeader><DialogTitle>{single ? "Publish this export" : "Publish your exports"}</DialogTitle><DialogDescription>Choose destinations and delivery once. YouTube schedules can wait for quality approval. Other posts require approved exports.</DialogDescription></DialogHeader>
      {pending && !plan && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" aria-hidden />Checking exports and connections…</p>}
      {plan && <>
        <div className="section-tabs mb-0" role="group" aria-label="Publishing time">{(["now", "schedule"] as const).map(value => <Button key={value} type="button" variant={mode === value ? "secondary" : "ghost"} aria-pressed={mode === value} disabled={pending} onClick={() => { if (value !== mode) show(value, true); }}>{value === "now" ? "Publish now" : "Schedule"}</Button>)}</div>
        <fieldset disabled={pending} className="space-y-2"><legend className="mb-2 text-sm font-medium">Destinations</legend>{plan.destinations.map(destination => { const Icon = destination.platform === "instagram" ? Camera : MonitorPlay; return <label key={destination.platform} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary/60 has-[:disabled]:cursor-default has-[:disabled]:opacity-60"><input className="size-4 shrink-0" type="checkbox" checked={selected.includes(destination.platform)} disabled={!destination.id || !destination.count} onChange={e => { setSelected(prev => e.target.checked ? [...prev, destination.platform] : prev.filter(p => p !== destination.platform)); setConsent(false); }} /><Icon className="size-4 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-sm font-medium capitalize">{destination.platform}</span><span className="block truncate text-xs text-muted-foreground">{destination.id ? destination.name : "Connect in Settings"}</span></span><span className="text-xs tabular-nums text-muted-foreground">{destination.id ? destination.heldForReview ? `${destination.count - destination.heldForReview} ready · ${destination.heldForReview} awaiting review` : `${destination.count} ready` : "Not connected"}</span></label>; })}</fieldset>
        <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">{mode === "schedule" ? <>Uses the next free times from this channel’s posting preset: {plan.timesHkt.join(", ")} HKT. Each platform keeps its own reservations. Keep the server running for Meta schedules.</> : "Uploads join the publishing queues immediately and are released publicly after platform processing. Limits or processing can delay publication."} <span className="mt-2 block">YouTube uses each clip’s saved title and description. Meta uses its title and hashtags. Use individual platform options to customize a caption.</span></div>
        {plan.paused && <p role="alert" className="text-sm text-warning">Publishing is paused for this project. Resume it in the publishing queue first.</p>}
        {!total && <p className="text-sm text-muted-foreground">No eligible exports for the selected destinations. Check Quality review or <Link href="/settings#publishing-settings" className="text-primary underline">connect an account</Link>.</p>}
        {hasMeta && <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={aiGenerated} disabled={pending} onChange={e => setAiGenerated(e.target.checked)} />Add Meta’s AI-generated content disclosure.</label>}
        <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={consent} disabled={pending} onChange={e => setConsent(e.target.checked)} />I approve {mode === "now" ? "public publishing" : "scheduled public release"} of {total} platform posts to the selected accounts.{held > 0 ? ` ${held} YouTube ${held === 1 ? "post will wait" : "posts will wait"} for quality approval.` : ""}</label>
      </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {failures.length > 0 && <details className="text-xs text-muted-foreground"><summary className="min-h-11 cursor-pointer py-3">{failures.length} posts need attention</summary><ul className="max-h-40 list-disc overflow-y-auto pl-4">{failures.map((failure,index) => <li key={index}>{failure}</li>)}</ul></details>}
      <DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Close</Button><Button type="button" disabled={pending || !total || !consent || plan?.paused} onClick={() => { if (!plan) return; setError(""); setFailures([]); start(async () => { try { const result = await publishExportBatch(videoId, clipIds, targets.map(d => ({platform: d.platform, destinationId: d.id!})), mode, consent, aiGenerated); await onChanged(); setConsent(false); if (result.ok) { toast.success(result.message); setOpen(false); } else { setError(result.message); setFailures(result.failures); } } catch { setError("The request was interrupted. Refresh to check queues before retrying."); } }); }}>{pending ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle2 aria-hidden />}{pending ? "Queuing…" : mode === "now" ? `Publish ${total} posts` : `Schedule ${total} posts`}</Button></DialogFooter>
    </DialogContent></Dialog>
  </>;
}
