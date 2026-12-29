import { useRef } from "react";
import { NarrationVoicePicker } from "../narration-voice-picker";
import { Switch } from "@/components/ui/switch";
import type { Race } from "@/lib/stats";

const switches = [
  ["enhancedChart", "Chart details", "Larger bars, scale markers and a crown for the leader."],
  ["smoothOvertakes", "Smooth overtakes", "Let bars pass side by side as they trade places."],
  ["movementIndicators", "Rank changes", "Highlight gains and losses with arrows."],
  ["eventCallouts", "Event callouts", "Show milestones, close races and changes at the top."],
  ["dynamicPacing", "Dynamic pacing", "Slow down for overtakes and speed through quiet years."],
  ["overtakeSounds", "Overtake sounds", "Play a soft swish when ranks change."],
  ["openingHook", "Opening question", "Introduce the race before the bars appear. Adds 3 seconds."],
  ["endingSummary", "Final summary", "Show the winner and biggest gains. Adds 4 seconds."],
] as const;

export function RaceControls({ data, update }: { data: Race; update: (next: Race) => void }) {
  const previousTheme = useRef<Race["theme"]>("midnight");
  const patch = (changes: Partial<Race>) => update({ ...data, ...changes });
  return <details open>
    <summary className="cursor-pointer py-4 font-semibold">Race effects</summary>
    <div className="grid gap-4 pb-5 sm:grid-cols-2">
      {switches.map(([key, label, hint]) => <div key={key} className="flex items-start justify-between gap-3">
        <label htmlFor={key} className="cursor-pointer">{label}
          <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{hint}</span>
        </label>
        <Switch id={key} checked={data[key]} onCheckedChange={on => patch({ [key]: on })} />
      </div>)}
    </div>
    <div className="mb-4 flex items-center justify-between gap-3">
      <label htmlFor="customTheme">Custom theme<span className="mt-1 block text-xs text-muted-foreground">Turn off to restore Editorial.</span></label>
      <Switch id="customTheme" checked={data.theme !== "editorial"} onCheckedChange={on => {
        if (!on) previousTheme.current = data.theme;
        patch({ theme: on ? previousTheme.current : "editorial" });
      }} />
    </div>
    {data.theme !== "editorial" && <label className="mb-5 block">Chart theme
      <select className="mt-2 block h-11 w-full rounded-lg border border-border bg-card px-3" value={data.theme}
        onChange={e => patch({ theme: e.target.value as Race["theme"] })}>
        <option value="midnight">Midnight</option>
        <option value="broadcast">Broadcast</option><option value="minimal">Minimal</option><option value="3d">3D bars</option>
      </select>
    </label>}
    <div className="mb-4 flex items-center justify-between gap-3">
      <label htmlFor="commentary">Kokoro narration<span className="mt-1 block text-xs text-muted-foreground">Read race highlights aloud. Adds 2 seconds to the final hold.</span></label>
      <Switch id="commentary" checked={data.narration} onCheckedChange={narration => patch({ narration })} />
    </div>
    {data.narration && <div className="mb-5 grid gap-3">
      <label>Commentary frequency
        <select className="mt-2 block h-11 w-full rounded-lg border border-border bg-card px-3" value={data.narrationFrequency}
          onChange={e => patch({ narrationFrequency: e.target.value as Race["narrationFrequency"] })}>
          <option value="highlights">Highlights only</option><option value="regular">Regular</option><option value="frequent">Frequent</option>
        </select>
      </label>
      <NarrationVoicePicker value={data.narrationVoice} onChange={narrationVoice => patch({ narrationVoice })} />
    </div>}
  </details>;
}
