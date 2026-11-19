"use client";

import { useState } from "react";
import Link from "next/link";
import { MonitorPlay as Facebook, Camera as Instagram, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pktInputToUtcIso, formatPkt } from "@/lib/schedule";
import type { MetaDestination } from "@/app/settings/meta-connect";
import type { VideoPayload } from "@/lib/video-payload";

type Platform = "facebook" | "instagram";
type Post = VideoPayload["clips"][number]["metaPosts"][number];

export function MetaReels({ clipId, caption, destination, posts, onChanged }: {
  clipId: string; caption: string; destination: MetaDestination | null; posts: Post[]; onChanged: () => void;
}) {
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function action(platform: Platform, action: "check" | "cancel") {
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/clips/${clipId}/meta`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform, action }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not update the post.");
      onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update the post."); }
    finally { setBusy(false); }
  }
  return <div className="mt-3 space-y-2 border-t border-border pt-3">
    {(["facebook", "instagram"] as const).map((target) => {
      const name = target === "facebook" ? "Facebook" : "Instagram";
      const Icon = target === "facebook" ? Facebook : Instagram;
      const post = posts.find((p) => p.platform === target);
      const connected = Boolean(target === "facebook" ? destination?.pageId : destination?.instagramId);
      if (post && !["attention", "cancelled"].includes(post.status)) return <div key={target} className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
        <p className="flex items-center gap-2 font-medium"><Icon className="size-4" aria-hidden />{name} · {post.status === "published" ? "Published" : post.status === "queued" ? "Queued" : post.status === "uploading" ? "Uploading file…" : post.status === "initializing" ? "Starting upload…" : post.status === "publishing" ? "Confirming publication…" : "Processing on Meta…"}</p>
        <p className="mt-1 text-muted-foreground">{post.destinationName}{post.status === "queued" && ` · ${formatPkt(Date.parse(post.scheduledAt))} PKT`}</p>
        {post.publishedUrl && <a href={post.publishedUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 text-primary hover:underline">View Reel <ExternalLink className="size-3.5" aria-hidden /></a>}
        {post.status === "queued" && <Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => action(target, "cancel")}>Cancel queued post</Button>}
      </div>;
      return <div key={target} className="space-y-2">
        {post?.status === "attention" && <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
          <p className="font-medium">{name} · Needs attention</p><p className="mt-1 text-muted-foreground">{post.error}</p>
          {post.hasRemote && <Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => action(target, "check")}>Check status</Button>}
          {!post.publishAttempted && <Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => action(target, "cancel")}>Cancel post</Button>}
        </div>}
        {connected && !post?.publishAttempted && <Button variant="outline" className="min-h-11 w-full" disabled={busy} onClick={() => setPlatform(target)}><Icon className="size-4" aria-hidden />{post?.status === "attention" ? `Retry ${name} Reel` : `Post to ${name}`}</Button>}
      </div>;
    })}
    {!destination && <Link href="/settings#publishing-settings" className="inline-flex min-h-11 items-center text-xs text-primary hover:underline">Connect Facebook & Instagram</Link>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    {platform && destination && <MetaReelDialog key={platform} clipId={clipId} platform={platform} destination={destination} defaultCaption={caption}
      onClose={() => setPlatform(null)} onChanged={onChanged} />}
  </div>;
}

function MetaReelDialog({ clipId, platform, destination, defaultCaption, onClose, onChanged }: {
  clipId: string; platform: Platform; destination: MetaDestination; defaultCaption: string; onClose: () => void; onChanged: () => void;
}) {
  const [caption, setCaption] = useState(defaultCaption.slice(0, 2200));
  const [when, setWhen] = useState("");
  const [consent, setConsent] = useState(false);
  const [aiGenerated, setAiGenerated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = platform === "facebook" ? "Facebook" : "Instagram";
  const destinationName = platform === "facebook" ? destination.pageName : `@${destination.instagramUsername || destination.instagramId}`;
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const res = await fetch(`/api/clips/${clipId}/meta`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        platform, caption, consent, aiGenerated, destinationId: platform === "facebook" ? destination.pageId : destination.instagramId,
        ...(when ? { scheduledAt: pktInputToUtcIso(when) } : {}),
      }) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not queue this Reel.");
      toast.success(when ? `${name} Reel scheduled.` : `${name} upload queued.`);
      onChanged(); onClose();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not queue this Reel."); }
    finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>Publish a Reel to {name}</DialogTitle><DialogDescription>Publish to {destinationName}. The Reel will be public.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <video aria-label="Export preview" controls preload="metadata" playsInline src={`/api/clips/${clipId}/file`} className="mx-auto max-h-52 rounded-lg bg-black" />
        <div className="space-y-2"><label htmlFor="meta-caption" className="text-sm font-medium">Caption</label>
          <textarea id="meta-caption" required maxLength={2200} rows={4} value={caption} onChange={(e) => setCaption(e.target.value)} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring" />
          <p className="text-xs text-muted-foreground">{caption.length.toLocaleString()} / 2,200</p></div>
        <div className="space-y-2"><label htmlFor="meta-when" className="text-sm font-medium">Upload time (PKT, optional)</label>
          <input id="meta-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
          <p className="text-xs text-muted-foreground">Leave blank to upload now. Keep AI Clipper running for scheduled uploads. Meta processing can delay publication.</p></div>
        <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" checked={aiGenerated} onChange={(e) => setAiGenerated(e.target.checked)} className="mt-1 size-4 shrink-0" />Add Meta’s AI-generated content disclosure</label>
        <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-4 shrink-0" />I reviewed this export and approve public posting to {destinationName}.</label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy || !consent || !caption.trim()}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{when ? "Schedule Reel" : "Upload & publish"}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
