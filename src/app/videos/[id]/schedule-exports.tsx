"use client";

import { useState, useTransition } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { scheduleYoutubeExports } from "./actions";

export function ScheduleExports({ videoId, channelId, channelTitle, clipIds, onChanged }: {
  videoId: string;
  channelId: string;
  channelTitle: string | null;
  clipIds: string[];
  onChanged: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startScheduling] = useTransition();
  const count = clipIds.length;

  function confirm() {
    setError(null);
    startScheduling(async () => {
      try {
        const result = await scheduleYoutubeExports(videoId, channelId, clipIds);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        await onChanged();
        setOpen(false);
        toast.success(result.message);
      } catch {
        setError("Couldn’t add the clips to the YouTube queue. Try again.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (pending) return;
      setError(null);
      setOpen(next);
    }}>
      <DialogTrigger render={<Button type="button" className="ml-auto" disabled={!count} />}>
        <CalendarClock className="size-4" aria-hidden />
        Schedule all{count > 0 && ` (${count})`}
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Schedule exports on YouTube</DialogTitle>
          <DialogDescription>
            Queue {count} finished {count === 1 ? "clip" : "clips"} for public release on {channelTitle || "your connected channel"} using the next available posting times in your Autopilot preset.
          </DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>Cancel</DialogClose>
          <Button type="button" onClick={confirm} disabled={pending || !count}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {pending ? "Queuing clips…" : "Schedule on YouTube"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
