import { ScaleEffects } from "../true-scale/controls";
import { EliminationEffects } from "../elimination/controls";
import { MapEffects } from "../conflict-map/controls";
import { QuizEffects } from "../higher-lower/controls";
import { BattleEffects } from "../battles/controls";
import { ChannelLogo } from "./channel-logo";
import { RaceControls } from "../stats-over-time/controls";
import { Switch } from "@/components/ui/switch";
import { SUBSCRIBE_STYLES } from "@/lib/subscribe-animation";
import type { StudioData } from "@/lib/stats";

function Range({ label, value, min, max, step, unit, change }: {
  label: string; value: number; min: number; max: number; step: number; unit: string; change: (n: number) => void;
}) {
  return <label className="grid gap-2 text-sm">
    <span className="flex justify-between gap-2">{label}<span className="tabular-nums text-primary">{value}{unit}</span></span>
    <input className="w-full accent-primary" type="range" min={min} max={max} step={step} value={value} onChange={event => change(Number(event.target.value))} />
  </label>;
}

const selectStyle = "mt-2 block h-11 w-full rounded-lg border border-border bg-card px-3";
export function StatsControls({ data, update, audio, chooseAudio, setBusy }: {
  setBusy: (busy: boolean) => void;
  data: StudioData; update: (next: StudioData) => void; audio: File | null; chooseAudio: (file: File | null) => void;
}) {
  const patch = (changes: Partial<StudioData>) => update({ ...data, ...changes } as StudioData);
  return <div className="divide-y divide-border border-y border-border text-sm">
    {"trueScale" in data ? <ScaleEffects data={data} update={update} /> : "elimination" in data ? <EliminationEffects data={data} update={update} /> : "map" in data ? <MapEffects data={data} update={update} /> : "quiz" in data ? <QuizEffects data={data} update={update} /> : "rounds" in data ? <BattleEffects data={data} update={update} /> : "years" in data ? <RaceControls data={data} update={update} /> : <>
    <fieldset className="pb-4">
      <legend className="py-4 font-semibold">Camera style</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {([
          ["comparison", "Side by side", "Grow each tower beside the previous one."],
          ["climb", "Tower climb", "Travel up a row of full-height towers on a fixed scale."],
        ] as const).map(([style, label, description]) => (
          <label key={style} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
            <input type="radio" name="cameraStyle" className="mt-1 accent-primary" checked={data.cameraStyle === style}
              onChange={() => patch({ cameraStyle: style })} />
            <span className="font-medium">{label}<span className="mt-1 block text-xs font-normal leading-relaxed text-muted-foreground">{description}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
    <div className="grid gap-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="manualScale" className="font-semibold">Manual tower scale</label>
        <Switch id="manualScale" checked={data.manualScale} onCheckedChange={manualScale => patch({ manualScale })} />
      </div>
      {data.manualScale && <>
        {data.cameraStyle === "climb" ?
          <Range label="Tower height" value={data.climbHeight} min={25} max={250} step={5} unit="%"
            change={climbHeight => patch({ climbHeight })} /> :
          <>
            <Range label="Tower height" value={data.comparisonHeight} min={25} max={110} step={5} unit="%"
              change={comparisonHeight => patch({ comparisonHeight })} />
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="fixedComparisonScale">Use the tallest tower as the scale for every pair</label>
              <Switch id="fixedComparisonScale" checked={data.fixedComparisonScale}
                onCheckedChange={fixedComparisonScale => patch({ fixedComparisonScale })} />
            </div>
          </>}
        <p className="text-xs leading-relaxed text-muted-foreground">
          100% uses the automatic height. {data.cameraStyle === "climb"
            ? "Higher values increase the distance the camera travels between towers."
            : data.fixedComparisonScale ? "Small values may look tiny next to the largest value." : "Each pair fills the selected height."}
          {" "}The final overview always fits all towers.
        </p>
      </>}
    </div>
    <details open>
      <summary className="cursor-pointer py-4 font-semibold">Countdown effects</summary>
      <div className="grid gap-4 pb-5 sm:grid-cols-2">
        {([
          ["curiosityHook", "Curiosity hook", "Open with a question based on your values."],
          ["dynamicPacing", "Dynamic pacing", "Move faster early and slow down for the top three."],
          ["liveComparisons", "Live comparisons", "Show the gain or multiple over the previous entry."],
          ["winnerSuspense", "Winner suspense", "Hide #1 until the count ends. Enable winner sounds for a soft buildup."],
        ] as const).map(([key, label, hint]) => (
          <div key={key} className="flex items-start justify-between gap-3">
            <label htmlFor={key} className="cursor-pointer">{label}
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{hint}</span>
            </label>
            <Switch id={key} checked={data[key]} onCheckedChange={on => patch({ [key]: on })} />
          </div>
        ))}
      </div>
    </details>
    <details>
      <summary className="cursor-pointer py-4 font-semibold">Facts and reading time</summary>
      <div className="grid gap-4 pb-5">
        <div className="flex justify-between"><label htmlFor="facts">Show facts after each selected reveal</label>
          <Switch id="facts" checked={data.showFacts} onCheckedChange={showFacts => patch({ showFacts })} /></div>
        {data.showFacts && <>
          <div className="flex justify-between"><label htmlFor="autoFacts">Fill empty facts with comparisons from the data</label>
            <Switch id="autoFacts" checked={data.autoFacts} onCheckedChange={autoFacts => patch({ autoFacts })} /></div>
          <label>Frequency
            <select className={selectStyle} value={data.factFrequency} onChange={e => patch({ factFrequency: e.target.value as typeof data.factFrequency })}>
              <option value="every">Every entry with a fact</option><option value="third">Every third entry</option>
              <option value="fifth">Every fifth entry</option><option value="random">Random · one per group of four</option>
            </select>
          </label>
          {data.factFrequency === "random" && <button type="button" className="justify-self-start text-primary" onClick={() => patch({ factSeed: Math.floor(Math.random() * 2147483647) })}>Shuffle placement</button>}
          <Range label="Minimum reading time" value={data.factSeconds} min={0} max={10} step={1} unit={data.factSeconds ? "s" : " · Auto"} change={factSeconds => patch({ factSeconds })} />
          <p className="text-xs text-muted-foreground">Add facts below each entry. Auto adjusts the hold to the length of the text.</p>
        </>}
      </div>
    </details>
    <details>
      <summary className="cursor-pointer py-4 font-semibold">Animation speed</summary>
      <div className="grid gap-5 pb-5">
        <Range label={data.dynamicPacing ? "Base time per entry" : "Time per entry"} value={data.secondsPerItem} min={1} max={5} step={0.1} unit="s" change={secondsPerItem => patch({ secondsPerItem })} />
        <Range label={data.cameraStyle === "climb" ? "Time spent moving" : "Time spent growing"} value={Math.round(data.growthFraction * 100)} min={40} max={95} step={1} unit="%" change={v => patch({ growthFraction: v / 100 })} />
        <Range label="Extra time on #1" value={data.winnerHold} min={1.5} max={6} step={0.5} unit="s" change={winnerHold => patch({ winnerHold })} />
      </div>
    </details>
    </>}
    <details>
      <summary className="cursor-pointer py-4 font-semibold">Music and sound effects</summary>
      <div className="grid gap-5 pb-5">
        <div className="flex items-center justify-between"><label htmlFor="ticks">{"trueScale" in data ? "Camera and button sounds" : "elimination" in data ? "Round and button sounds" : "map" in data ? "Camera and button sounds" : "quiz" in data ? "Intro, countdown and button sounds" : "rounds" in data ? "Round and button sounds" : "years" in data ? "Timeline ticks" : "Counter ticks"}</label>
          <Switch id="ticks" checked={data.soundEffects} onCheckedChange={soundEffects => patch({ soundEffects })} /></div>
        <div className="flex items-center justify-between"><label htmlFor="podium">{"trueScale" in data ? "Final reveal sound" : "elimination" in data ? "Winner chime" : "map" in data ? "Impact sound" : "quiz" in data ? "Answer chime" : "years" in data ? "Final reveal sound" : "Winner sounds · buildup and impact"}</label>
          <Switch id="podium" checked={data.podiumSounds} onCheckedChange={podiumSounds => patch({ podiumSounds })} /></div>
        <Range label="Effects volume" min={0} max={100} step={1} value={Math.round(data.effectsVolume * 100)} unit="%" change={v => patch({ effectsVolume: v / 100 })} />
        <label>Background track
          <select className={selectStyle} value={data.background} onChange={e => patch({ background: e.target.value as StudioData["background"] })}>
            <option value="none">Off</option><option value="pulse">Pulse · Instrumental</option><option value="custom">My audio file</option>
          </select>
        </label>
        {data.background === "custom" && <label className="grid min-w-0 gap-2 text-xs text-muted-foreground">
          {audio?.name ?? "MP3, WAV or M4A · Up to 25 MB"}
          <input type="file" className="max-w-full file:mr-3 file:rounded-lg file:bg-muted file:p-3 file:text-foreground" accept=".mp3,.wav,.m4a"
            onChange={e => chooseAudio(e.target.files?.[0] ?? null)} />
        </label>}
        {data.background !== "none" && <Range label="Track volume" min={0} max={100} step={1} value={Math.round(data.backgroundVolume * 100)} unit="%" change={v => patch({ backgroundVolume: v / 100 })} />}
      </div>
    </details>
    <details>
      <summary className="cursor-pointer py-4 font-semibold">Channel and ending</summary>
      <div className="grid gap-5 pb-5">
        {"branding" in data && <div className="flex items-center justify-between"><label htmlFor="branding">Show channel branding</label>
          <Switch id="branding" checked={data.branding} onCheckedChange={branding => patch({ branding })} /></div>}
        <ChannelLogo logo={data.channelLogo} change={channelLogo => patch({ channelLogo })} setBusy={setBusy} />
        <label>Channel name at the bottom
          <input className="mt-2 block border border-border bg-card" placeholder="@yourchannel" maxLength={32} value={data.channelName} onChange={e => patch({ channelName: e.target.value })} />
        </label>
        <label>Subscribe + follow end screen
          <select className={selectStyle} value={data.subscribeAnimation} onChange={e => patch({ subscribeAnimation: e.target.value as StudioData["subscribeAnimation"] })}>
            <option value="none">Off</option>
            {SUBSCRIBE_STYLES.map(style => <option key={style.id} value={style.id}>{style.name}</option>)}
          </select>
        </label>
        {data.subscribeAnimation !== "none" && <Range label="Ending duration" min={2} max={6} step={0.5} value={data.subscribeDuration} unit="s" change={subscribeDuration => patch({ subscribeDuration })} />}
      </div>
    </details>
  </div>;
}
