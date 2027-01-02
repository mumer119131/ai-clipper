"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, Pause, Play, Upload, Plus, X, ImagePlus, Film } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Delivery } from "./delivery";
import type { StatsChannel, StatsDelivery } from "@/lib/stats-delivery";
import { StatsPresets, type Preset } from "./presets";
import { StatsControls } from "./controls";
import "./stats.css";
import { backgroundGain, statsTimeline, outroStart, sampleStats, statsFps, statsFrames, statsSounds, statsSchema, raceSchema, type StudioData } from "@/lib/stats";
import { raceStart, racePlan } from "@/lib/race-plan";
import { BattleEditor } from "../battles/controls";
import { ScaleEditor } from "../true-scale/controls";
import { scalePlan } from "@/lib/true-scale";
import { scaleSchema } from "@/lib/stats";
import scaleExample from "../../../public/stats/true-scale.json";
import { EliminationEditor } from "../elimination/controls";
import { eliminationPlan } from "@/lib/elimination";
import { eliminationSchema } from "@/lib/stats";
import eliminationExample from "../../../public/stats/elimination.json";
import { MapEditor } from "../conflict-map/controls";
import { mapPlan } from "@/lib/conflict-map";
import mapExample from "../../../public/stats/conflict-map.json";
import { mapSchema } from "@/lib/stats";
import { QuizEditor } from "../higher-lower/controls";
import { quizPlan } from "@/lib/higher-lower";
import quizExample from "../../../public/stats/higher-lower.json";
import { quizSchema, type StudioKind, battleSchema } from "@/lib/stats";
import { battlePlan } from "@/lib/battle";
import battleExample from "../../../public/stats/battle.json";
import population from "../../../public/stats/population.json";
import { RaceTable } from "../stats-over-time/table";
import { StatsFrame } from "../../../remotion/StatsFrame";

const sampleScale = scaleSchema.parse(scaleExample);
const sampleElimination = eliminationSchema.parse(eliminationExample);
const sampleMap = mapSchema.parse(mapExample);
const sampleQuiz = quizSchema.parse(quizExample);
const sampleBattle = battleSchema.parse(battleExample);
const sampleRace = raceSchema.parse(population);
const fileStyle = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-muted";
const samples = new Set([...sampleStats.items, ...sampleRace.items].map(item => item.image));
async function portrait(source: string, files: File[], signal: AbortSignal, fullFlag=false) {
  const file = files.find(item => item.name === source);
  if (!file && !samples.has(source) && !/^https:\/\//i.test(source)) throw new Error("Select the matching picture file.");
  const blob = file ?? await fetch(source, { signal, credentials: "omit", referrerPolicy: "no-referrer" }).then(response => {
    if (!response.ok) throw new Error();
    return response.blob();
  });
  if (!blob || blob.size > 10000000) throw new Error();
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 240;
    const side = Math.min(bitmap.width, bitmap.height);
    if(fullFlag) canvas.getContext("2d")!.drawImage(bitmap,0,0,240,240);
    else canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 240, 240);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}

function Preview({ data, audio }: { data: StudioData; audio: File | null }) {
  const frames = statsFrames(data);
  const mapPreview = "map" in data ? mapPlan(data) : null;
  const scalePreview = "trueScale" in data ? scalePlan(data) : null;
  const still = "trueScale" in data ? scalePreview!.stages[Math.min(data.items.length-1, 6)].end-8 : "elimination" in data ? eliminationPlan(data).stages[0].start + 10 : "map" in data ? (mapPreview?.intro ? Math.floor(mapPreview.intro / 2) : mapPlan(data).events[0].impact + 6) : "quiz" in data ? quizPlan(data).intro + 12 : "rounds" in data ? battlePlan(data).rounds[0].reveal + 12 : "years" in data ? raceStart(data) : data.manualScale || data.cameraStyle === "climb" ? statsTimeline(data)[1].end :
    data.subscribeAnimation === "none" ? frames - 1 : Math.floor((outroStart(data) + frames) / 2);
  const [frame, setFrame] = useState(still);
  const firstPlay = useRef(true);
  const [orbit,setOrbit] = useState<[number,number]>([0,0]);
  const drag = useRef<{x:number;y:number;start:[number,number]}|null>(null);
  const [playing, setPlaying] = useState(false);
  const facts = useMemo(() => !("cameraStyle" in data) ? [] : statsTimeline(data).filter(entry => entry.fact), [data]);
  const cues = useMemo(() => statsSounds(data), [data]);
  const position = useRef(still);
  const narrationInput = useMemo(() => "narration" in data && data.narration
    ? JSON.stringify({ ...data, channelLogo: undefined, items: data.items.map(item => ({ ...item, image: undefined })) }) : "", [data]);
  type Line = { src: string; frame: number; duration: number; rate: number; text: string };
  const [voice, setVoice] = useState<{ key: string; lines: Line[]; error?: string } | null>(null);
  const waiting = !!narrationInput && voice?.key !== narrationInput;
  useEffect(() => {
    if (!narrationInput) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/stats/narration", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: narrationInput, signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const lines: Line[] = await response.json();
        if (!controller.signal.aborted) setVoice({ key: narrationInput, lines });
      } catch {
        if (!controller.signal.aborted) setVoice({ key: narrationInput, lines: [], error: "Voice unavailable. Check Kokoro or try a longer timeline." });
      }
    }, 550);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [narrationInput]);
  useEffect(() => {
    if (!playing || waiting) return;
    const speech = voice?.key === narrationInput ? voice.lines.map(line => {
      const player = new Audio(line.src);
      player.playbackRate = line.rate;
      return { ...line, player };
    }) : [];
    const start = performance.now();
    const initial = position.current;
    const sounds = new Map<string, HTMLAudioElement>();
    for (const { file } of cues) {
      if (!sounds.has(file)) sounds.set(file, new Audio("/stats/" + file));
    }
    const url = data.background === "custom" && audio ? URL.createObjectURL(audio) : null;
    const track = url ?? (data.background === "pulse" ? "/stats/pulse.mp3" : "");
    const music = track ? new Audio(track) : null;
    if (music) {
      music.loop = true;
      music.volume = backgroundGain(data, initial);
      music.onloadedmetadata = () => { music.currentTime = initial / statsFps % music.duration; };
      void music.play().catch(() => {});
    }
    let resume = true;
    let previous = initial - 1;
    let animation: number;
    function tick() {
      const next = (initial + Math.floor((performance.now() - start) * statsFps / 1000)) % frames;
      if (next < previous) {
        previous = -1;
        if (music) music.currentTime = 0;
      }
      for (const line of speech) {
        if (next < line.frame || next >= line.frame + line.duration) continue;
        if (previous >= line.frame && !resume) continue;
        line.player.currentTime = (next - line.frame) * line.rate / statsFps;
        void line.player.play().catch(() => {});
      }
      if (music) music.volume = backgroundGain(data, next);
      for (const cue of cues) {
        if (cue.frame <= previous || cue.frame > next || next - cue.frame > 3) continue;
        const audio = sounds.get(cue.file)!;
        audio.volume = data.effectsVolume;
        audio.currentTime = 0;
        void audio.play().catch(() => {});
      }
      resume = false;
      position.current = previous = next;
      setFrame(next);
      animation = requestAnimationFrame(tick);
    }
    tick();
    return () => {
      cancelAnimationFrame(animation);
      sounds.forEach(audio => audio.pause());
      speech.forEach(line => line.player.pause());
      music?.pause();
      if (url) URL.revokeObjectURL(url);
    };
  }, [playing, frames, cues, data, audio, waiting, voice, narrationInput]);
  return <div className="mx-auto w-full max-w-[min(354px,34vh)]">
    <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-[#faf9f5] shadow-xl">
      {"map" in data && <div aria-hidden className="absolute inset-x-0 top-[22%] z-10 h-[42%] touch-none cursor-grab active:cursor-grabbing"
        onPointerDown={e=>{
          e.currentTarget.setPointerCapture(e.pointerId);
          setPlaying(false);
          drag.current={x:e.clientX,y:e.clientY,start:orbit};
        }} onPointerMove={e=>{
          const d=drag.current;
          if(!d)return;
          const scale=180/e.currentTarget.clientWidth;
          setOrbit([d.start[0]-(e.clientX-d.x)*scale,Math.max(-170,Math.min(170,d.start[1]+(e.clientY-d.y)*scale))]);
        }} onLostPointerCapture={()=>{drag.current=null}}/>}
      <StatsFrame data={data} frame={frame} orbit={orbit} picture={src =>
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="" src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />} />
    </div>
    <div className="mt-3 flex items-center gap-3">
      <Button variant="secondary" size="icon" aria-label={playing ? "Pause" : "Play"} onClick={() => {
        if (!playing && (frame === frames - 1 || firstPlay.current)) position.current = 0;
        firstPlay.current = false;
        setOrbit([0,0]);
        setPlaying(!playing);
      }}>{playing ? <Pause /> : <Play />}</Button>
      <input className="min-w-0 flex-1 accent-primary" aria-label="Preview frame" type="range" min={0} max={frames - 1}
        value={frame} onChange={event => { setPlaying(false); setOrbit([0,0]); firstPlay.current = false; position.current = Number(event.target.value); setFrame(position.current); }} />
      <span className="text-xs tabular-nums">{(frame / statsFps).toFixed(1)} / {(frames / statsFps).toFixed(1)}s</span>
    </div>
    {"map" in data && <div className="mt-3 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2 text-muted-foreground">Drag the globe to explore
        <button className="text-primary" onClick={()=>setOrbit([0,0])}>Reset view</button></div>
      <div className="flex flex-wrap gap-1.5">
        {data.mapIntro && <button aria-pressed={frame < (mapPreview?.intro ?? 0)}
          className="rounded-lg border border-border px-2 py-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          onClick={()=>{setPlaying(false); firstPlay.current=true; setOrbit([0,0]); position.current=0; setFrame(0)}}>Intro</button>}
        {mapPreview?.events.map(e=>
        <button key={e.index} title={e.item.name} aria-label={e.item.year+" "+e.item.name} aria-pressed={frame>=e.start&&frame<e.end}
          className="rounded-lg border border-border px-2 py-2 tabular-nums aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          onClick={()=>{setPlaying(false); firstPlay.current=false; setOrbit([0,0]); position.current=e.impact+6; setFrame(position.current)}}>{e.item.year}</button>)}</div>
      <p className="text-muted-foreground">Play and export use the animated camera.</p>
    </div>}
    {waiting && <p className="mt-2 text-xs" role="status">Preparing Kokoro narration…</p>}
    {voice?.key === narrationInput && (voice.error ? <p role="alert">{voice.error}</p> :
      <details className="mt-3 text-xs"><summary className="cursor-pointer">Narration script ({voice.lines.length})</summary>
        {voice.lines.map(line => <p key={line.frame} className="mt-2">{(line.frame / statsFps).toFixed(1)}s · {line.text}</p>)}
      </details>)}
    {scalePreview && <select aria-label="Jump to object" className="mt-3 w-full rounded-lg border border-border bg-card p-2 text-xs" value="" onChange={event=>{
      setPlaying(false); firstPlay.current=false; position.current=Number(event.target.value); setFrame(position.current);
    }}>
      <option value="" disabled>Preview an object</option>
      {scalePreview.stages[0].start>0 && <option value={0}>Intro</option>}
      {scalePreview.stages.map(({start,move,item},i)=><option key={start} value={start+move}>{i+1} · {item.name}</option>)}
      {scalePreview.final<scalePreview.end && <option value={scalePreview.final}>Final comparison</option>}
    </select>}
    {"elimination" in data && <select aria-label="Jump to elimination" className="mt-3 w-full rounded-lg border border-border bg-card p-2 text-xs" value="" onChange={event=>{
      setPlaying(false); firstPlay.current=false; position.current=Number(event.target.value); setFrame(position.current);
    }}>
      <option value="" disabled>Preview a round or result</option>
      {data.opening && <option value={0}>Intro</option>}
      {eliminationPlan(data).stages.flatMap(({start,reveal,rule},i)=>[
        <option key={start} value={start}>{i+1} · {rule.label}</option>,
        <option key={reveal} value={reveal+5}>{i+1} · Eliminations</option>
      ])}
      {data.winnerReveal && <option value={eliminationPlan(data).final+22}>Winner</option>}
    </select>}
    {"quiz" in data && <select aria-label="Jump to question" className="mt-3 w-full rounded-lg border border-border bg-card p-2 text-xs" value="" onChange={event => {
      setPlaying(false);
      firstPlay.current = false;
      position.current = Number(event.target.value);
      setFrame(position.current);
    }}>
      <option value="" disabled>Preview a question or answer</option>
      {quizPlan(data).questions.flatMap(({ challenger, start, reveal }, i) => [
        <option key={start} value={start + 10}>{i+1} · {challenger.name}</option>,
        <option key={reveal} value={reveal + 12}>{i+1} · Reveal answer</option>,
      ])}
      {data.scorePrompt && <option value={quizPlan(data).final + 20}>Score prompt</option>}
    </select>}
    {"rounds" in data && <select aria-label="Jump to round" className="mt-3 w-full rounded-lg border border-border bg-card p-2 text-xs" value="" onChange={event => {
      setPlaying(false);
      firstPlay.current = false;
      position.current = Number(event.target.value);
      setFrame(position.current);
    }}>
      <option value="" disabled>Preview a round</option>
      {battlePlan(data).rounds.map(({ round, reveal }, i) => <option key={i} value={reveal + 12}>{i+1} · {round.label}</option>)}
      {data.finalResult && <option value={battlePlan(data).final + 30}>Final result</option>}
    </select>}
    {"years" in data && data.eventCallouts && racePlan(data).events.length > 0 &&
      <select aria-label="Jump to event" className="mt-3 w-full rounded-lg border border-border bg-card p-2 text-xs" value="" onChange={event => {
        setPlaying(false);
        firstPlay.current = false;
        position.current = Number(event.target.value);
        setFrame(position.current);
      }}>
        <option value="" disabled>Preview events ({racePlan(data).events.length})</option>
        {racePlan(data).events.map(e => <option key={e.frame} value={e.frame + 10}>{(e.frame / statsFps).toFixed(1)}s · {e.text}</option>)}
      </select>}
    {facts.length > 0 && <select aria-label="Jump to a fact" className="mt-3 w-full rounded-lg border border-border bg-card p-2 text-xs"
      value="" onChange={event => {
        setPlaying(false);
        firstPlay.current = false;
        position.current = Number(event.target.value);
        setFrame(position.current);
      }}>
      <option value="" disabled>Preview facts ({facts.length})</option>
      {facts.map(({ item, end }) => <option key={end} value={end + 7}>{((end + 7) / statsFps).toFixed(1)}s · {item.name}</option>)}
    </select>}
  </div>;
}

export default function StatsEditor({ channel, kind, presets }: { kind: StudioKind; presets: Preset[]; channel: StatsChannel }) {
  const scale = kind === "scale", elimination = kind === "elimination", map = kind === "map", race = kind === "race", battle = kind === "battle", quiz = kind === "quiz";
  const example = useMemo(() => JSON.stringify(scale ? scaleExample : elimination ? eliminationExample : map ? mapExample : quiz ? quizExample : battle ? battleExample : race ? population : sampleStats, null, 2), [race, battle, quiz, map, elimination, scale]);
  const [saved, setSaved] = useState<{ videoId: string; message: string } | null>(null);
  const [audio, setAudio] = useState<File | null>(null);
  const [text, setText] = useState(example);
  const [files, setFiles] = useState<File[]>([]);
  const [data, setData] = useState<StudioData | null>(null);
  const [jsonMode, setJsonMode] = useState(false);
  const [draft, setDraft] = useState<StudioData>(scale ? sampleScale : elimination ? sampleElimination : map ? sampleMap : quiz ? sampleQuiz : battle ? sampleBattle : race ? sampleRace : sampleStats);
  const [error, setError] = useState("");
  const [rendering, setRendering] = useState(false);
  const [download, setDownload] = useState("");
  const portraits = useRef(new Map<string, string>());
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => { if (download) URL.revokeObjectURL(download); }, [download]);

  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  function update(next: StudioData) {
    setDraft(next);
    edit(JSON.stringify(next, null, 2), files);
  }

  function edit(next: string, photos: File[]) {
    if (text === next && photos === files) return;
    if (photos !== files) portraits.current.clear();
    setLoading(true);
    setText(next);
    setFiles(photos);
    setSaved(null);
    setDownload("");
    setError("");

  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let raw: unknown;
      try { raw = JSON.parse(text); } catch { setData(null); setError("Check your JSON syntax, including quotes and commas."); return; }
      const parsed = (scale ? scaleSchema : elimination ? eliminationSchema : map ? mapSchema : quiz ? quizSchema : battle ? battleSchema : race ? raceSchema : statsSchema).safeParse(raw);
      if (!parsed.success) {
        setData(null);
        const issue = parsed.error.issues[0];
        setError(issue.path.length ? issue.path.join(".") + " — " + issue.message : issue.message);
        return;
      }
      if (jsonMode) setDraft(structuredClone(parsed.data));
      for (const item of parsed.data.items) {
        if (!item.image || ("showImages" in parsed.data && !parsed.data.showImages)) { delete item.image; continue; }
        try {
          const source = item.image;
          item.image = portraits.current.get(source) ?? await portrait(source, files, controller.signal, elimination && source.startsWith("/stats/flags/"));
          if (controller.signal.aborted) return;
          if (portraits.current.size >= 50) portraits.current.clear();
          portraits.current.set(source, item.image);
        } catch {
          if (controller.signal.aborted) return;
          setData(null);
          setError("Couldn’t load the picture for " + item.name + ". Use a local filename and select its file, or remove the image field.");
          return;
        }
        if (controller.signal.aborted) return;
      }
      setData(parsed.data);
    }
    const timer = setTimeout(() => load().finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    }), 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [text, files, jsonMode, race, battle, quiz, map, elimination, scale]);

  async function render(delivery?: StatsDelivery) {
    if (!data) return;
    const controller = new AbortController();
    request.current = controller;
    setRendering(true);
    setError("");
    try {
      const body = new FormData();
      body.set("data", JSON.stringify(data));
      if (data.background === "custom" && audio) body.set("audio", audio);
      if (delivery) body.set("delivery", JSON.stringify(delivery));
      const response = await fetch("/api/stats", { method: "POST", body, signal: controller.signal,
        headers: delivery ? { "x-stats-delivery": "1" } : undefined });
      if (!response.ok) {
        setError(response.status < 500 ? await response.text() : "Export failed. Check the server log and Library before retrying.");
        return;
      }
      if (delivery) {
        const result = await response.json();
        setSaved(result);
        setDownload("/api/clips/" + result.clipId + "/file?download");
      } else setDownload(URL.createObjectURL(await response.blob()));
    } catch {
      if (!controller.signal.aborted || delivery) setError(delivery
        ? "Request interrupted. Check the Library and posting queue before retrying." : "Export failed. Try again.");
    } finally {
      setRendering(false);
    }
  }

  const deliveryPanel = (
        <div className="mt-5">
          {saved ? <div role="status" className="rounded-xl border border-border bg-card p-4 text-sm">
            <p>{saved.message}</p>
            <Link href={"/videos/" + saved.videoId} className="mt-2 inline-block font-medium text-primary underline">Open export and publishing queue</Link>
          </div> : <Delivery data={data} key={text + (audio?.name ?? "")} channel={channel} seconds={data ? statsFrames(data) / statsFps : 0}
            disabled={!data || loading || busy || rendering || (data.background === "custom" && !audio)} onRender={render} />}
        </div>
  );

  return <div className="stats-editor workspace-page !pt-6">
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
      <h1 className="workspace-title">{scale ? "True Scale" : elimination ? "Elimination Battle" : map ? "Conflict Map" : quiz ? "Higher or Lower" : battle ? "Head-to-head battles" : race ? "Stats over time" : "Stats shorts"}</h1>
      <div className="flex flex-wrap items-center gap-2">
        {(race || battle || quiz || map || elimination || scale) && <a className="mr-2 py-3 text-sm font-medium text-primary lg:hidden" href="#stats-preview">Preview ↓</a>}
        {rendering && <Button variant="outline" onClick={() => request.current?.abort()}>Cancel</Button>}
        {download ? <a className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground" href={download} download={scale ? "true-scale.mp4" : elimination ? "elimination.mp4" : map ? "conflict-map.mp4" : quiz ? "higher-lower.mp4" : battle ? "battle.mp4" : race ? "stats-over-time.mp4" : "stats-short.mp4"}><Download size={16} /> Download MP4</a> :
          <Button onClick={() => render()} disabled={!data || loading || busy || rendering || (data.background === "custom" && !audio)}>{rendering ? <><Loader2 className="animate-spin" /> Rendering…</> : <><Film /> Render MP4 only</>}</Button>}
      </div>
    </div>
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,1fr)] xl:gap-14">
      <fieldset disabled={rendering || busy} className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex gap-1 rounded-lg bg-muted/60 p-1">
            {[map ? "Timeline" : "Table", "JSON"].map((label, i) => <button key={label} aria-pressed={jsonMode === Boolean(i)}
              disabled={!i && (loading || !data)} onClick={() => setJsonMode(Boolean(i))}
              className="min-h-10 rounded-md px-4 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-primary disabled:opacity-50">{label}</button>)}
          </div>
          <label className={fileStyle}><Upload size={16} /> Import JSON
            <input className="sr-only" type="file" accept=".json,application/json" onChange={async event => {
              const file = event.target.files?.[0];
              if (!file) return;
              event.target.value = "";
              if (file.size > (race ? 680000 : 280000)) { setError(race ? "Choose a JSON file under 680 KB." : "Choose a JSON file under 280 KB."); return; }
              try { edit(await file.text(), files); setJsonMode(true); } catch { setError("Couldn’t read this file."); }
            }} />
          </label>
        </div>
        <StatsPresets initial={presets} channelId={channel.id} data={draft} busy={busy} setBusy={setBusy}
          unavailable={loading || !data} apply={style => {
            setAudio(null);
            const next = { ...draft, ...style, channelLogo: style.channelLogo };
            update(next as StudioData);
          }} />
        {!race && !battle && !quiz && !map && !elimination && !scale && deliveryPanel}
        {jsonMode ? <>
          <textarea aria-label={map ? "Timeline JSON" : "Ranking JSON"} spellCheck={false} value={text} onChange={event => edit(event.target.value, files)}
            className="mt-5 h-[390px] w-full rounded-xl border border-border bg-card p-4 font-mono text-[13px] leading-6 focus-visible:outline-2 focus-visible:outline-ring" />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{scale ? "Set trueScale to true. Each object needs a name, model, size and measure (mm, cm, m, km, ft or mi). Order by physical size." : elimination ? "Use elimination set to true, rules with gte or lte thresholds, and one score per rule for each contender. End with one winner." : map ? 'Use map set to “conflict”, an actor country, an optional hook (90 characters max), and chronological items with year, name, action and caption.' : quiz ? 'Keep "quiz": "higher-lower". Add 1–10 pairs to items. The first value in each pair is visible and the second is hidden. Each item needs a name and value.' : battle ? "Use two items and 1–30 rounds. Each round needs a label, left and right values, and optionally a unit and lowerWins." : race ? "Use 2–40 entries with a values array matching the years in order." : "Use 2–25 entries."} {!map && <>Each image can be a filename or an HTTPS link that allows browser access. Select matching files below.</>}</p>
        </> : <>
          <label className="mt-5 block text-xs text-muted-foreground">Video title
            <input className="mt-1 block text-xl font-semibold tracking-tight text-foreground" maxLength={54} value={draft.title}
              onChange={e => update({ ...draft, title: e.target.value })} />
          </label>
          {"unit" in draft && <label className="my-4 block text-xs text-muted-foreground">Unit<input className="mt-1 block text-sm text-foreground" value={draft.unit} maxLength={25} onChange={e => update({ ...draft, unit: e.target.value })} /></label>}
          {!("years" in draft) && <label className="mb-4 block text-xs text-muted-foreground">Data source (optional, YouTube description)
            <input className="mt-1 block text-sm text-foreground" maxLength={150} value={draft.source}
              onChange={e => update({ ...draft, source: e.target.value })} />
          </label>}
          {"trueScale" in draft && <ScaleEditor data={draft} update={update} />}
          {"elimination" in draft && <EliminationEditor data={draft} update={update} addPhoto={(i,file)=>{
            const name="entry-"+crypto.randomUUID()+".jpg";
            const next={...draft,items:draft.items.map((row,j)=>i===j?{...row,image:name}:row)};
            setDraft(next);
            edit(JSON.stringify(next,null,2),[...files,new File([file],name,{type:file.type})]);
          }}/>}
          {"map" in draft && <MapEditor data={draft} update={update} />}
          {"quiz" in draft && <QuizEditor data={draft} update={update} photos={data?.items.map(item => item.image) ?? []}
            addPhoto={(index, file) => {
              const name = Date.now() + "-" + file.name;
              const next = { ...draft, items: draft.items.map((row, i) => index === i ? { ...row, image: name } : row) };
              setDraft(next);
              edit(JSON.stringify(next, null, 2), [...files.filter(f => f.name !== name), new File([file], name, { type: file.type })]);
            }} />}
          {"rounds" in draft && <BattleEditor data={draft} update={update} photos={data?.items.map(item => item.image) ?? []}
            addPhoto={(index, file) => {
              const name = index + "-" + file.name;
              const next = { ...draft, items: draft.items.map((row, i) => index === i ? { ...row, image: name } : row) };
              setDraft(next);
              edit(JSON.stringify(next, null, 2), [...files.filter(f => f.name !== name), new File([file], name, { type: file.type })]);
            }} />}
          <StatsControls setBusy={setBusy} data={draft} update={update} audio={audio} chooseAudio={file => {
            setSaved(null);
            setDownload("");
            if (file && (file.size > 25_000_000 || !/\.(mp3|wav|m4a)$/i.test(file.name))) {
              setAudio(null);
              setError("Select an MP3, WAV or M4A under 25 MB.");
              return;
            }
            setError("");
            setAudio(file);
          }} />
          {"trueScale" in draft || "elimination" in draft || "map" in draft || "quiz" in draft || "rounds" in draft ? null : "years" in draft ? <RaceTable data={draft} update={update} photos={data?.items.map(item => item.image) ?? []}
            addPhoto={(i, file) => {
              const name = i + "-" + file.name;
              const next = { ...draft, items: draft.items.map((row, index) => index === i ? { ...row, image: name } : row) };
              setDraft(next);
              edit(JSON.stringify(next, null, 2), [...files.filter(f => f.name !== name), new File([file], name, { type: file.type })]);
            }} /> : <>
          <div className="stats-row mt-7 pb-2 text-xs font-medium text-muted-foreground"><span /><span>Name</span><span className="text-right">Value</span></div>
          {draft.items.map((item, index) => {
            const changeItem = (patch: Partial<typeof item>) => {
              update({ ...draft, items: draft.items.map((row, i) => index === i ? { ...row, ...patch } : row) });
            }
            const image = data?.items[index]?.image;
            return <div key={index} className="stats-row border-t border-border py-2 text-sm">
              <label className="grid size-10 place-items-center overflow-hidden rounded-full bg-muted hover:ring-2 hover:ring-primary">
                {image ? <span className="size-full bg-cover bg-center" style={{ backgroundImage: `url("${image}")` }} /> : <ImagePlus size={16} />}
                <input type="file" aria-label={"Picture for entry " + (index + 1)} className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const name = index + "-" + file.name;
                  const next = { ...draft, items: draft.items.map((row, i) => index === i ? { ...row, image: name } : row) };
                  setDraft(next);
                  edit(JSON.stringify(next, null, 2), [...files.filter(f => f.name !== name), new File([file], name, { type: file.type })]);
                }} />
              </label>
              <input aria-label={"Name " + (index + 1)} maxLength={24} value={item.name} onChange={e => changeItem({ name: e.target.value })} />
              <input aria-label={"Value " + (index + 1)} className="text-right tabular-nums" type="number" min={0} value={item.value || ""} onChange={e => changeItem({ value: Number(e.target.value) })} />
              <button aria-label={"Remove entry " + (index + 1)} disabled={draft.items.length <= 2} className="grid h-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                onClick={() => update({ ...draft, items: draft.items.filter((_, i) => i !== index) })}><X size={16} /></button>
              {draft.showFacts && <input className="col-start-2 col-end-5 text-xs text-muted-foreground" placeholder="Add a fact (optional)" aria-label={"Fact for " + item.name}
                maxLength={100} value={item.fact ?? ""} onChange={e => changeItem({ fact: e.target.value })} />}
            </div>;
          })}
          <button className={fileStyle + " mt-2 text-primary"} disabled={draft.items.length >= 25}
            onClick={() => update({ ...draft, items: [...draft.items, { name: "New entry", value: 1 }] })}><Plus size={16} /> Add entry</button>
          </>}
        </>}
        {(battle || quiz || map || elimination || scale) && <>
          <a className={fileStyle} download={scale ? "my-true-scale.json" : elimination ? "my-elimination.json" : map ? "my-conflict-map.json" : quiz ? "my-quiz.json" : "my-battle.json"} href={"data:application/json;charset=utf-8," + encodeURIComponent(text)}>Save my JSON</a>
          {deliveryPanel}
        </>}
        {race && <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <button type="button" className="font-medium text-primary" onClick={() => {
              if (text !== example && !window.confirm("Replace the current timeline? Save your JSON first to keep your changes.")) return;
              const initial = raceSchema.parse({ title: "New ranking", unit: "Total", years: [2020, 2021], items: [
                { name: "Entry 1", values: [10, 15] }, { name: "Entry 2", values: [8, 20] },
              ] });
              update(initial);
            }}>Start with two entries</button>
            <a className="text-primary" download="my-timeline.json" href={"data:application/json;charset=utf-8," + encodeURIComponent(text)}>Save my JSON</a>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">The sample uses <a className="underline" href="https://data.worldbank.org/indicator/SP.POP.TOTL" target="_blank" rel="noreferrer">World Bank population data</a> and <a className="underline" href="https://flagpedia.net/download/api" target="_blank" rel="noreferrer">Flagpedia flags</a>. Values between years are interpolated.</p>
          {deliveryPanel}
        </>}
        {jsonMode && draft.background === "custom" && !audio && <p className="mt-3 text-sm text-muted-foreground">Choose your track in Table → Music and sound effects.</p>}
        {error && <p role="alert" className="my-3 text-sm text-destructive">{error}</p>}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-muted-foreground">
          {jsonMode && !map && !scale && <label className={fileStyle}><ImagePlus size={16} /> Add pictures
            <input className="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={event => {
              const incoming = Array.from(event.target.files ?? []);
              edit(text, [...incoming, ...files.filter(file => !incoming.some(item => item.name === file.name))]);
            }} />
          </label>}
          <a className={fileStyle} download={scale ? "true-scale.json" : elimination ? "elimination.json" : map ? "conflict-map.json" : quiz ? "higher-lower.json" : battle ? "battle.json" : race ? "population.json" : "stats-example.json"} href={"data:application/json;charset=utf-8," + encodeURIComponent(example)}><Download size={15} /> Example JSON</a>
        </div>
      </fieldset>
      <section id="stats-preview" aria-label="Video preview" className="scroll-mt-20 min-w-0 rounded-2xl border border-border bg-card px-4 py-5 lg:sticky lg:top-20">
        <div className="mb-4 flex items-center justify-between gap-2 px-1 text-xs text-muted-foreground"><h2 className="text-sm font-medium text-foreground">Preview</h2>1080 × 1920 · 30 fps</div>
        {data ? <Preview key={("trueScale" in data ? "scale" : "elimination" in data ? "elimination" : "map" in data ? "map" : "quiz" in data ? "quiz" : "rounds" in data ? "battle" : "years" in data ? "race" : data.cameraStyle + data.manualScale) + statsFrames(data)} data={data} audio={audio} /> : <p className="py-20 text-center text-sm text-muted-foreground">{map ? (error ? "Check your timeline." : "Loading timeline…") : error ? "Check your ranking data." : "Loading ranking…"}</p>}
      </section>
    </div>
  </div>;
}
