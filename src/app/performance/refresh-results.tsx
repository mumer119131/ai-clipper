"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { refreshPerformance, setChannelOpening } from "./actions";
import type { OpeningMode } from "@/lib/generation-settings";

export function RefreshResults() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  return <div className="grid gap-2">
    <Button className="min-h-11 justify-self-start" variant="outline" disabled={pending} onClick={() => startTransition(async () => {
      const result = await refreshPerformance();
      setMessage(result.message);
    })}>{pending ? "Syncing…" : "Refresh results"}</Button>
    {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
  </div>;
}

export function UseOpening({ opening }: { opening: OpeningMode }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  return <div className="mt-3 grid gap-2">
    <Button variant="outline" className="min-h-11 justify-self-start" disabled={pending} onClick={() => startTransition(async () => {
      const result = await setChannelOpening(opening);
      setMessage(result.message);
    })}>{pending ? "Saving…" : "Use this opening in Autopilot"}</Button>
    {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
  </div>;
}
