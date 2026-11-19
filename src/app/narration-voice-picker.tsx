"use client";

import { useId, useState } from "react";
import { NARRATION_VOICES, voiceAccent, voiceGender, type NarrationVoice } from "@/lib/narration-voices";
import { Label } from "@/components/ui/label";

export function NarrationVoicePicker({ value, onChange }: { value: NarrationVoice; onChange: (voice: NarrationVoice) => void }) {
  const id = useId();
  const [gender, setGender] = useState("all");
  const [unavailable, setUnavailable] = useState(false);
  const voices = NARRATION_VOICES.filter(([voice]) => gender === "all" || voiceGender(voice) === gender);
  const selected = NARRATION_VOICES.find(([voice]) => voice === value)!;
  return <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
    <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <div className="grid gap-2"><Label htmlFor={`${id}-gender`}>Voice type</Label>
        <select id={`${id}-gender`} value={gender} onChange={(e) => {
          const next = e.target.value;
          setGender(next);
          if (next !== "all" && voiceGender(value) !== next) {
            setUnavailable(false);
            onChange(next === "Male" ? "am_michael" : "af_heart");
          }
        }} className="h-11 min-w-0 rounded-lg border border-input bg-background px-3 text-sm">
          <option value="all">All voices</option><option value="Female">Female</option><option value="Male">Male</option>
        </select></div>
      <div className="grid gap-2"><Label htmlFor={`${id}-voice`}>Narration voice</Label>
        <select id={`${id}-voice`} value={value} onChange={(e) => { setUnavailable(false); onChange(e.target.value as NarrationVoice); }} className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm">
          {!voices.some(([voice]) => voice === value) && <option value={value}>{selected[1]} · {voiceGender(value)} · {voiceAccent(value)} (current)</option>}
          {voices.map(([voice, name]) => <option key={voice} value={voice}>{name} · {voiceGender(voice)} · {voiceAccent(voice)}{voice === "af_heart" ? " · Default" : ""}</option>)}
        </select></div>
    </div>
    <p className="text-xs text-muted-foreground">Listen to a saved sample of {selected[1]}. This voice will read the hook in your exports.</p>
    <audio key={value} aria-label={`${selected[1]} narration voice sample`} controls preload="metadata" src={`/narration-voices/${value}.mp3`} className="h-10 w-full" onError={() => setUnavailable(true)} />
    {unavailable && <p role="status" className="text-xs text-destructive">The sample could not load. Reload the page to try again.</p>}
  </div>;
}
