"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, MonitorPlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { disconnectYoutubeAction } from "./youtube-actions";
import Link from "next/link";

export function YoutubeConnect({
  creatorChannelId,
  configured,
  channelTitle,
  connected,
}: {
  creatorChannelId: string;
  configured: boolean;
  channelTitle: string | null;
  connected: boolean;
}) {
  const [pending, startTransition] = useTransition();

  if (!configured) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        Set <code className="text-foreground">YOUTUBE_CLIENT_ID</code> and{" "}
        <code className="text-foreground">YOUTUBE_CLIENT_SECRET</code> in <code>.env</code> to enable
        publishing.
      </div>
    );
  }

  if (connected) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/40 bg-success/10 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="size-4.5 shrink-0 text-success" aria-hidden />
          <div>
            <p className="text-sm font-medium">Connected{channelTitle ? ` — ${channelTitle}` : ""}</p>
            <p className="text-xs text-muted-foreground">Clips can be published from the video page.</p>
            <Link href="/performance" className="inline-flex min-h-11 items-center text-sm text-primary underline">View channel results</Link>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await disconnectYoutubeAction(creatorChannelId);
              toast.success("YouTube disconnected.");
            })
          }
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Disconnect
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <a
        href={`/api/youtube/auth?channel=${encodeURIComponent(creatorChannelId)}`}
        className="inline-flex h-10 w-fit items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <MonitorPlay className="size-4.5" aria-hidden />
        Connect YouTube
      </a>
      <p className="text-xs text-muted-foreground">
        Google will ask which YouTube channel to connect to this workspace.
      </p>
    </div>
  );
}
