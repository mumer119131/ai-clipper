import Link from "next/link";
import { useRef, useState } from "react";
import type { StatsChannel, StatsDelivery } from "@/lib/stats-delivery";

export function Delivery({ channel, seconds, disabled, onRender }: {
  channel: StatsChannel; seconds: number; disabled: boolean;
  onRender: (plan: StatsDelivery) => void;
}) {
  const requestId = useRef("");
  const [mode, setMode] = useState<StatsDelivery["mode"]>("library");
  const [targets, setTargets] = useState<StatsDelivery["targets"]>([]);
  const [consent, setConsent] = useState(false);
  const [aiGenerated, setAiGenerated] = useState(false);
  const posting = mode !== "library";
  const limit = targets.some(t => t.platform === "facebook") ? 90 : targets.some(t => t.platform === "youtube") ? 180 : 900;
  const action = mode === "now" ? "publish" : mode === "schedule" ? "schedule" : "save";
  return <fieldset disabled={disabled} className="mb-5 grid gap-3 rounded-xl border border-border bg-card p-4 text-sm">
    <div className="flex flex-wrap justify-between gap-2"><strong>Save and publish</strong><span className="text-primary">{channel.name}</span></div>
    <div className="grid grid-cols-3 rounded-lg bg-muted p-1" role="group" aria-label="After rendering">
      {(["library", "schedule", "now"] as const).map(value => <button key={value} type="button" aria-pressed={mode === value}
        className="min-h-10 rounded-md px-1 text-xs font-semibold aria-pressed:bg-card aria-pressed:text-primary"
        onClick={() => { setMode(value); setConsent(false); }}>
        {value === "library" ? "Library only" : value === "schedule" ? "Schedule" : "Publish now"}
      </button>)}
    </div>
    {!posting ? <p className="text-xs text-muted-foreground">Save a finished Short in this channel’s Library. You can publish it later from Exports.</p> : <>
      {channel.destinations.map(d => <label key={d.platform} className="flex min-h-10 items-center gap-3 has-[:disabled]:opacity-60">
        <input type="checkbox" disabled={!d.id} checked={targets.some(t => t.platform === d.platform)} onChange={e => {
          if (!d.id) return;
          setTargets(e.target.checked ? [...targets, { platform: d.platform, destinationId: d.id }] : targets.filter(t => t.platform !== d.platform));
          setConsent(false);
        }} />
        <span className="capitalize">{d.platform}</span><span className="ml-auto truncate text-xs text-muted-foreground">{d.id ? d.name : "Not connected"}</span>
      </label>)}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {mode === "schedule" ? "Next free slot per platform · " + channel.slots.join(", ") + " PKT. Keep the server running." : "Uploads join the public publishing queue after rendering."}
        {" "}The video title is used as the caption. <Link className="text-primary underline" href="/settings#publishing-settings">Manage accounts</Link>
      </p>
      {targets.some(t => t.platform !== "youtube") && <label className="flex items-start gap-2"><input type="checkbox" checked={aiGenerated} onChange={e => setAiGenerated(e.target.checked)} />Add Meta’s AI-generated content disclosure</label>}
      {seconds > limit && <p role="alert" className="text-destructive">Shorten the video to {limit}s or remove the limiting platform.</p>}
      <label className="flex items-start gap-2"><input type="checkbox" disabled={!targets.length} checked={consent} onChange={e => setConsent(e.target.checked)} />
        I approve {mode === "now" ? "public posting" : "scheduled public release"} on the selected accounts.</label>
    </>}
    <button type="button" className="min-h-11 rounded-lg bg-primary px-3 font-semibold text-primary-foreground disabled:opacity-50"
      disabled={posting && (!consent || !targets.length || seconds > limit)} onClick={() => {
        requestId.current ||= crypto.randomUUID();
        onRender({ mode, channelId: channel.id, requestId: requestId.current, targets: posting ? targets : [], consent, aiGenerated });
        setConsent(false);
      }}>Render and {action}</button>
  </fieldset>;
}
