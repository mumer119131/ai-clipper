"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Music2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { disconnectTiktokAction } from "./tiktok-actions";

export function TiktokConnect({
  creatorChannelId,
  configured,
  displayName,
  connected,
}: {
  creatorChannelId: string;
  configured: boolean;
  displayName: string | null;
  connected: boolean;
}) {
  const [pending, startTransition] = useTransition();

  if (!configured) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        Set <code className="text-foreground">TIKTOK_CLIENT_KEY</code> and{" "}
        <code className="text-foreground">TIKTOK_CLIENT_SECRET</code> in <code>.env</code> to enable
        posting.
      </div>
    );
  }

  if (connected) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/40 bg-success/10 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="size-4.5 shrink-0 text-success" aria-hidden />
          <div>
            <p className="text-sm font-medium">Connected{displayName ? ` — ${displayName}` : ""}</p>
            <p className="text-xs text-muted-foreground">Clips can be posted from the video page.</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await disconnectTiktokAction(creatorChannelId);
              toast.success("TikTok disconnected.");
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
        href={`/api/tiktok/auth?channel=${encodeURIComponent(creatorChannelId)}`}
        className="inline-flex h-10 w-fit items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <Music2 className="size-4.5" aria-hidden />
        Connect TikTok
      </a>
      <p className="text-xs text-muted-foreground">
        TikTok restricts unaudited apps to <strong>private (only me)</strong> posts.
      </p>
    </div>
  );
}
