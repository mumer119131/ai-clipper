"use client";

import { useState, useTransition } from "react";
import { MonitorPlay as Facebook, Camera as Instagram, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { disconnectMetaAction, selectMetaPageAction } from "./meta-actions";

export type MetaDestination = { pageId: string; pageName: string; instagramId: string | null; instagramUsername: string | null };

export function MetaConnect({ channelId, configured, account, pages }: {
  channelId: string; configured: boolean; account: MetaDestination | null;
  pages: { id: string; name: string; instagramUsername: string | null }[];
}) {
  const [pending, startTransition] = useTransition();
  const [pageId, setPageId] = useState("");
  const [error, setError] = useState("");
  function run(action: () => Promise<{ ok: boolean; message: string }>) {
    setError("");
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) setError(result.message); else toast.success(result.message);
      } catch { setError("Could not update the connection. Try again."); }
    });
  }
  return <div className="space-y-4">
    {account && <div className="space-y-2 rounded-lg border border-success/40 bg-success/10 p-4">
      <p className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-4 text-success" aria-hidden />Connected to this creator channel</p>
      <p className="flex items-center gap-2 text-sm"><Facebook className="size-4" aria-hidden />{account.pageName}</p>
      <p className="flex items-center gap-2 text-sm"><Instagram className="size-4" aria-hidden />{account.instagramId ? `@${account.instagramUsername || account.instagramId}` : "No linked Instagram account. Link a professional account to this Page, then reconnect."}</p>
      <Button variant="ghost" className="min-h-11" disabled={pending} onClick={() => run(() => disconnectMetaAction(channelId))}>Disconnect Meta</Button>
    </div>}
    {pages.length > 0 && <div className="space-y-3 rounded-lg border border-border p-4">
      <label htmlFor="meta-page" className="block text-sm font-medium">Choose your Facebook Page</label>
      <select id="meta-page" value={pageId} disabled={pending} onChange={(event) => setPageId(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
        <option value="">Select a Page…</option>
        {pages.map((p) => <option key={p.id} value={p.id}>{p.name}{p.instagramUsername ? ` · @${p.instagramUsername}` : " · Facebook only"}</option>)}
      </select>
      <p className="text-xs text-muted-foreground">The linked Instagram account is connected with the selected Page. Choose within 10 minutes of signing in.</p>
      <Button className="min-h-11" disabled={!pageId || pending} onClick={() => run(() => selectMetaPageAction(channelId, pageId))}>{pending && <Loader2 className="size-4 animate-spin" aria-hidden />}Use this Page</Button>
    </div>}
    {configured ? <form method="post" action="/api/meta/connect"><input type="hidden" name="channel" value={channelId} /><Button type="submit" variant="outline" className="min-h-11"><Facebook className="size-4" aria-hidden />{account ? "Reconnect / choose another Page" : "Connect Facebook & Instagram"}</Button></form> :
      <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground">Meta app setup is required. Add <code>META_APP_ID</code>, <code>META_APP_SECRET</code>, <code>META_LOGIN_CONFIG_ID</code>, and an HTTPS <code>META_APP_URL</code> to <code>.env</code>, then restart.</div>}
    <p className="text-xs text-muted-foreground">Publishes Facebook Page Reels and Reels on its linked professional Instagram account. Personal profiles aren’t supported.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
