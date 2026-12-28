"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { sampleStats, statsFps, statsFrames, statsSchema, type Stats } from "@/lib/stats";
import { StatsFrame } from "../../../remotion/StatsFrame";

const example = JSON.stringify(sampleStats, null, 2);
const fileStyle = "block w-full min-w-0 text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-border file:bg-secondary file:px-3 file:py-3 file:text-foreground";

async function portrait(source: string, files: File[], signal: AbortSignal) {
  const file = files.find(item => item.name === source);
  if (!file && !/^https:\/\//i.test(source)) throw new Error("Select the matching picture file.");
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
    canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 240, 240);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}

function Preview({ data }: { data: Stats }) {
  const frames = statsFrames(data);
  const [frame, setFrame] = useState(frames - 1);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setFrame(value => (value + 1) % frames), 1000 / statsFps);
    return () => clearInterval(timer);
  }, [playing, frames]);
  return <div className="mx-auto w-full max-w-[340px]">
    <div className="aspect-[9/16] overflow-hidden rounded-2xl border border-border">
      <StatsFrame data={data} frame={frame} picture={src =>
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="" src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />} />
    </div>
    <div className="mt-3 flex items-center gap-3">
      <Button variant="secondary" size="icon" aria-label={playing ? "Pause" : "Play"} onClick={() => {
        if (frame === frames - 1) setFrame(0);
        setPlaying(!playing);
      }}>{playing ? <Pause /> : <Play />}</Button>
      <input className="min-w-0 flex-1 accent-primary" aria-label="Preview frame" type="range" min={0} max={frames - 1}
        value={frame} onChange={event => { setPlaying(false); setFrame(Number(event.target.value)); }} />
      <span className="text-xs tabular-nums">{(frame / statsFps).toFixed(1)} / {(frames / statsFps).toFixed(1)}s</span>
    </div>
  </div>;
}

export default function StatsPage() {
  const [text, setText] = useState(example);
  const [files, setFiles] = useState<File[]>([]);
  const [data, setData] = useState<Stats | null>(sampleStats);
  const [error, setError] = useState("");
  const [rendering, setRendering] = useState(false);
  const [download, setDownload] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => { if (download) URL.revokeObjectURL(download); }, [download]);

  function edit(next: string, photos: File[]) {
    if (text === next && photos === files) return;
    setText(next);
    setFiles(photos);
    setDownload("");
    setError("");
    setData(null);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let raw: unknown;
      try { raw = JSON.parse(text); } catch { setError("Check your JSON syntax, including quotes and commas."); return; }
      const parsed = statsSchema.safeParse(raw);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        setError(issue.path.join(".") + " — " + issue.message);
        return;
      }
      for (const item of parsed.data.items) {
        if (!item.image) { delete item.image; continue; }
        try {
          item.image = await portrait(item.image, files, controller.signal);
        } catch {
          if (!controller.signal.aborted) setError("Couldn’t load the picture for " + item.name + ". Use a local filename and select its file, or remove the image field.");
          return;
        }
        if (controller.signal.aborted) return;
      }
      setData(parsed.data);
    }
    const timer = setTimeout(load, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [text, files]);

  async function render() {
    if (!data) return;
    const controller = new AbortController();
    request.current = controller;
    setRendering(true);
    setError("");
    try {
      const response = await fetch("/api/stats", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data), signal: controller.signal });
      if (response.status === 409) {
        setError("Another stats video is rendering. Try again shortly.");
        return;
      }
      if (!response.ok) throw new Error();
      setDownload(URL.createObjectURL(await response.blob()));
    } catch {
      if (!controller.signal.aborted) setError("Export failed. Check the server log and retry.");
    } finally {
      setRendering(false);
    }
  }

  return <div className="workspace-page">
    <PageHeader eyebrow="Studio" title="Stats shorts" description="Turn a ranking into a countdown. Towers rise from the smallest value to the largest." />
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
      <section className="min-w-0 rounded-2xl border border-border bg-card p-5">
        <fieldset disabled={rendering} className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Ranking data</h2>
            <a className="inline-flex items-center gap-2 text-sm text-primary hover:underline" download="stats-example.json"
              href={"data:application/json;charset=utf-8," + encodeURIComponent(example)}><Download size={15} /> Example JSON</a>
          </div>
          <input className={fileStyle} type="file" aria-label="Import JSON" accept=".json,application/json" onChange={async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            event.target.value = "";
            if (file.size > 100000) { setError("Choose a JSON file under 100 KB."); return; }
            try { edit(await file.text(), files); } catch { setError("Couldn’t read this file."); }
          }} />
          <p className="text-xs leading-relaxed text-muted-foreground">Enter 2–25 names with positive values. Set secondsPerItem from 1 to 5. The sample uses fictional creators.</p>
          <textarea aria-label="Ranking JSON" spellCheck={false} value={text} onChange={event => edit(event.target.value, files)}
            className="h-72 w-full rounded-xl border border-border bg-background p-4 font-mono text-xs leading-5 focus-visible:outline-2 focus-visible:outline-ring" />
          <label className="block text-sm font-medium">Pictures (optional)
            <span className="my-2 block text-xs font-normal leading-relaxed text-muted-foreground">Add <code>{'"image": "nova.jpg"'}</code> to an item and select its file below, or use an HTTPS URL that allows browser access. Missing pictures default to initials.</span>
            <input className={fileStyle} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={event => edit(text, Array.from(event.target.files ?? []))} />
          </label>
        </fieldset>
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {download ? <a className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground" href={download} download="stats-short.mp4"><Download size={16} /> Download MP4</a> :
            <Button onClick={render} disabled={!data || rendering}>{rendering ? <><Loader2 className="animate-spin" /> Rendering…</> : "Render MP4"}</Button>}
          {rendering && <Button variant="outline" onClick={() => request.current?.abort()}>Cancel</Button>}
          <span className="text-xs text-muted-foreground">1080 × 1920 · 30 fps · Silent</span>
        </div>
      </section>
      <section className="min-w-0 rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-4 text-lg font-semibold">Preview</h2>
        {data ? <Preview data={data} /> : <p className="text-sm text-muted-foreground">{error ? "Fix the ranking to preview." : "Loading ranking…"}</p>}
      </section>
    </div>
  </div>;
}
