import { ArrowDown, ArrowUp, ImagePlus, Plus, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { Battle } from "@/lib/stats";
import { battlePlan } from "@/lib/battle";
import { NarrationVoicePicker } from "../narration-voice-picker";
import population from "../../../public/stats/population.json";

type Props = { data: Battle; update: (next: Battle) => void };
const field = "block rounded-md border border-border bg-card text-sm";
const options = [
  ["vsIntro", "Animated VS intro"],
  ["showImages", "Pictures and flags"],
  ["showBars", "Comparison bars"],
  ["animatedBars", "Animate bars and values"],
  ["liveScore", "Live scoreboard"],
  ["roundSuspense", "Pause before each reveal"],
  ["roundWinners", "Round winner callouts"],
  ["finalResult", "Final result"],
  ["celebration", "Winner celebration"],
  ["autoSeo", "Automatic YouTube details"],
  ["narration", "Kokoro narration"],
] as const;

export function BattleEffects({ data, update }: Props) {
  return <details open>
    <summary className="cursor-pointer py-4 font-semibold">Battle effects</summary>
    <div className="grid gap-x-6 gap-y-4 pb-5 sm:grid-cols-2">
      {options.map(([key,label]) => <div key={key} className="flex items-center justify-between gap-2">
        <label htmlFor={key}>{label}</label>
        <Switch id={key} checked={data[key]} disabled={key === "celebration" && !data.finalResult}
          onCheckedChange={on => update({ ...data, [key]: on })} />
      </div>)}
    </div>
    <label className="grid gap-3 pb-5">Time per round · {Math.max(data.narration ? 4 : 2, data.secondsPerRound)}s
      <input className="accent-primary" type="range" min={data.narration ? 4 : 2} max={10} step={.5}
        value={Math.max(data.narration ? 4 : 2, data.secondsPerRound)} onChange={e => update({ ...data, secondsPerRound: Number(e.target.value) })} />
    </label>
    {data.narration && <div className="grid gap-3 pb-5">
      <p className="text-xs text-muted-foreground">Narration reads the matchup, round names and final result when enabled. Allow at least 4 seconds per round.</p>
      <NarrationVoicePicker value={data.narrationVoice} onChange={narrationVoice => update({ ...data, narrationVoice })} />
    </div>}
  </details>;
}

export function BattleEditor({ data, update, photos, addPhoto }: Props & {
  photos: (string | undefined)[]; addPhoto: (i: number, file: File) => void;
}) {
  const plan = battlePlan(data);
  function move(i: number, j: number) {
    const rounds = data.rounds.slice();
    [rounds[i], rounds[j]] = [rounds[j], rounds[i]];
    update({ ...data, rounds });
  }
  return <div className="pb-5 text-sm">
    <div className="grid gap-3 sm:grid-cols-2">
      {data.items.map((item, i) => {
        const change = (patch: Partial<typeof item>) => update({ ...data, items: data.items.map((row, j) => i === j ? { ...row, ...patch } : row) });
        const side = i ? "Right" : "Left";
        return <div key={i} className="min-w-0 rounded-xl border border-border bg-muted/30 p-3">
          <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
            <span className={i ? "size-2 rounded-full bg-orange-400" : "size-2 rounded-full bg-blue-400"} />{side} contender
          </div>
          <div className="flex items-center gap-3">
            <label className="grid size-12 shrink-0 place-items-center rounded-full border border-border bg-cover bg-center hover:ring-2 hover:ring-primary"
              style={photos[i] ? {backgroundImage: 'url("' + photos[i] + '")'} : undefined}>
              {!photos[i] && <ImagePlus size={18}/>}
              <input aria-label={side + " picture"} className="sr-only" type="file" accept="image/png,image/jpeg,image/webp"
                onChange={e => { const file = e.target.files?.[0]; if (file) addPhoto(i, file); e.target.value = ""; }} />
            </label>
            <input className={field + " font-semibold"} maxLength={24} aria-label={side + " name"} value={item.name} onChange={e => change({ name: e.target.value })} />
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs">
            <select aria-label={side + " flag"} value={population.items.some(row => row.image === item.image) ? item.image : ""}
              className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-card px-2"
              onChange={e => change({ image: e.target.value || undefined })}>
              <option value="">Initial or custom image</option>
              {population.items.map(row => <option key={row.image} value={row.image}>{row.name} flag</option>)}
            </select>
            <label className="p-1 text-primary">Upload<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp"
              aria-label={side + " upload"} onChange={e => { const file = e.target.files?.[0]; if (file) addPhoto(i,file); e.target.value = ""; }} /></label>
            {item.image && <button aria-label={"Remove " + side + " picture"} onClick={() => change({image: undefined})}><X size={16}/></button>}
          </div>
        </div>;
      })}
    </div>
    <div className="mt-5 flex items-center justify-between gap-3">
      <label htmlFor="multipleRounds">Multiple rounds</label>
      <Switch id="multipleRounds" checked={data.multipleRounds} onCheckedChange={multipleRounds => update({ ...data, multipleRounds })}/>
    </div>
    {!data.multipleRounds && <p className="mt-1 text-xs text-muted-foreground">Only the first round will play. Other rounds are kept for later.</p>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
      <strong>Rounds · {plan.rounds.length}</strong>
      <span className="text-xs text-muted-foreground">Final score <b className="ml-1 text-base tabular-nums text-foreground">{plan.score.join(" – ")}</b></span>
    </div>
    <p className="mb-3 mt-1 text-xs leading-relaxed text-muted-foreground">One point per win. Ties add no points. Choose lower for times, costs or ranks.</p>
    {plan.rounds.map(({ round }, i) => {
      const patch = (change: Partial<typeof round>) => update({ ...data, rounds: data.rounds.map((row,j) => i === j ? { ...row, ...change } : row) });
      return <div key={i} className="border-t border-border py-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium">Round {i+1}</span>
          <select className="mr-auto h-8 rounded-md border border-border bg-card px-1 text-xs" aria-label={"Winning rule " + (i+1)}
            value={round.lowerWins ? "low" : "high"} onChange={e => patch({ lowerWins: e.target.value === "low" })}>
            <option value="high">Higher wins</option><option value="low">Lower wins</option>
          </select>
          <button className="p-1 disabled:opacity-25" disabled={!i} aria-label={"Move round " + (i+1) + " up"} onClick={() => move(i,i-1)}><ArrowUp size={16}/></button>
          <button className="p-1 disabled:opacity-25" disabled={i === plan.rounds.length-1} aria-label={"Move round " + (i+1) + " down"} onClick={() => move(i,i+1)}><ArrowDown size={16}/></button>
          <button className="p-1 disabled:opacity-25" disabled={plan.rounds.length === 1} aria-label={"Remove round " + (i+1)}
            onClick={() => update({ ...data, rounds: data.rounds.filter((_,j) => i !== j) })}><X size={16}/></button>
        </div>
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-[1.2fr_.85fr_1fr_1fr]">
          <label className="min-w-0 text-xs text-muted-foreground">Metric or year<input className={field + " mt-1 text-foreground"} maxLength={36} value={round.label} onChange={e => patch({ label: e.target.value })} /></label>
          <label className="min-w-0 text-xs text-muted-foreground">Unit<input className={field + " mt-1 text-foreground"} maxLength={18} value={round.unit} onChange={e => patch({ unit: e.target.value })} /></label>
          {(["left","right"] as const).map((side,j) => <label key={side} className="min-w-0 text-xs">
            <span className="block truncate">{data.items[j].name}</span>
            <input type="number" className={field + " mt-1 tabular-nums"} min={0} step="any" value={round[side]}
              onChange={e => patch({ [side]: Number(e.target.value) })} />
          </label>)}
        </div>
      </div>;
    })}
    {data.multipleRounds && <button className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg bg-muted px-3 font-medium text-primary disabled:opacity-50"
      disabled={data.rounds.length >= 30} onClick={() => update({ ...data, rounds: [...data.rounds, { label: "New metric", unit: "", left: 0, right: 0, lowerWins: false }] })}>
      <Plus size={16}/> Add round</button>}
  </div>;
}
