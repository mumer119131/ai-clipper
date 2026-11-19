"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveCreatorChannel } from "../channel-actions";
import { MAX_CONTENT_CONTEXT } from "@/lib/pipeline/editorial-context";

type Channel = { id: string; name: string; instagramUrl: string | null; facebookUrl: string | null; contentContext: string | null; streamerName: string | null };

export function ChannelSettings({ channel }: { channel: Channel }) {
  const [creating, setCreating] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await saveCreatorChannel(creating ? null : channel.id, {
          name: String(form.get("name") ?? ""),
          instagramUrl: String(form.get("instagram") ?? ""),
          facebookUrl: String(form.get("facebook") ?? ""),
          streamerName: String(form.get("streamerName") ?? ""),
          contentContext: String(form.get("contentContext") ?? ""),
        });
        if (!result.ok) { setError(result.message); return; }
        setCreating(false);
        toast.success(result.message);
      } catch {
        setError("Could not save the channel. Try again.");
      }
    });
  }

  return (
    <section id="channel" className="mb-8 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{creating ? "New creator channel" : "Creator channel"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Group a library and publishing accounts under one name.</p>
        </div>
        <Button type="button" variant="outline" className="min-h-11" disabled={pending} onClick={() => { setCreating(!creating); setError(""); }}>
          {!creating && <Plus aria-hidden />}{creating ? "Cancel" : "New channel"}
        </Button>
      </div>
      <form key={creating ? "new" : channel.id} onSubmit={submit} className="mt-4">
        <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="creator-name">Channel name</Label>
            <Input id="creator-name" name="name" required maxLength={60} defaultValue={creating ? "" : channel.name} className="h-11" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="creator-instagram">Instagram profile link</Label>
            <Input id="creator-instagram" name="instagram" type="url" maxLength={300} defaultValue={creating ? "" : channel.instagramUrl ?? ""} className="h-11" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="creator-facebook">Facebook Page link</Label>
            <Input id="creator-facebook" name="facebook" type="url" maxLength={300} defaultValue={creating ? "" : channel.facebookUrl ?? ""} className="h-11" />
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">Optional profile shortcuts. Connect publishing accounts below to upload Reels directly.</p>
          <div className="grid gap-2 sm:col-span-2"><Label htmlFor="creator-streamer">Default streamer name (optional)</Label><Input id="creator-streamer" name="streamerName" maxLength={100} defaultValue={creating ? "" : channel.streamerName ?? ""} placeholder="e.g. IShowSpeed" /><p className="text-xs text-muted-foreground">An identity hint for the AI. Override it for each project or preset when you clip someone else.</p></div>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="creator-context">AI content context <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <textarea id="creator-context" name="contentContext" rows={3} maxLength={MAX_CONTENT_CONTEXT}
              defaultValue={creating ? "" : channel.contentContext ?? ""}
              placeholder="GTA 6 gameplay with streamer commentary and in-game character dialogue. Focus on reactions and story payoffs."
              aria-describedby="creator-context-help"
              className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring" />
            <p id="creator-context-help" className="text-xs text-muted-foreground">Tell the AI what you clip and who might be speaking. Applies to this creator channel.</p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
          <Button type="submit" className="min-h-11 w-fit">{pending ? "Saving…" : creating ? "Create channel" : "Save channel"}</Button>
        </fieldset>
      </form>
    </section>
  );
}
