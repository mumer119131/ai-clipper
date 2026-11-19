"use client";

import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SplitScreenLayout } from "@/components/split-screen-layout";
import { FULL_FRAME, gameplayRegion, parseCropRegion, type CropRegion, type SplitScreen } from "@/lib/split-screen";

type Point = { x: number; y: number };
type Area = "facecam" | "gameplay";

function point(event: PointerEvent<HTMLDivElement>): Point {
  const bounds = event.currentTarget.getBoundingClientRect();
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) };
}

function rectangle(a: Point, b: Point): CropRegion {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

export function SplitScreenEditor({ clipId, sourceUrl = "", enabled, value, onEnabled, onChange }: {
  clipId?: string;
  sourceUrl?: string;
  enabled: boolean;
  value: SplitScreen | null;
  onEnabled: (enabled: boolean) => void;
  onChange: (value: SplitScreen) => void;
}) {
  const id = useId();
  const [frame, setFrame] = useState<{ url: string; aspect: number }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [area, setArea] = useState<Area>("facecam");
  const [draft, setDraft] = useState<CropRegion>();
  const start = useRef<Point>(null);
  const request = useRef<AbortController>(null);
  const currentValue = useRef(value);
  useEffect(() => { currentValue.current = value; }, [value]);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    return () => { if (frame) URL.revokeObjectURL(frame.url); };
  }, [frame]);

  async function loadFrame() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    let url: string | undefined;
    try {
      const response = await fetch(clipId ? `/api/clips/${clipId}/split-frame` : "/api/source-frame", {
        method: "POST", signal: controller.signal,
        ...(!clipId ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: sourceUrl || referenceUrl }) } : {}),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Could not load the preview frame.");
      }
      url = URL.createObjectURL(await response.blob());
      const image = new window.Image();
      image.src = url;
      await image.decode();
      if (controller.signal.aborted) return;
      const aspect = image.naturalWidth / image.naturalHeight;
      if (aspect < 0.2 || aspect > 8) throw new Error("Unsupported source aspect ratio.");
      setFrame({ url, aspect });
      if (currentValue.current && Math.abs(currentValue.current.sourceAspect - aspect) > 0.000001) onChange({ ...currentValue.current, sourceAspect: aspect });
      url = undefined;
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load the preview frame.");
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function selectRegion(candidate: CropRegion) {
    if (!frame) return;
    const region = parseCropRegion(candidate);
    if (!region) {
      setError("Choose a box at least 3% wide and high, within the frame.");
      return;
    }
    setError("");
    if (area === "gameplay" && value) {
      onChange({ ...value, gameplay: region });
    } else {
      onChange({
        gameplay: null, gameplayOnTop: false, fillGameplay: false, ...value,
        facecam: region, sourceAspect: frame.aspect,
      });
    }
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    if (!start.current) return;
    const region = rectangle(start.current, point(event));
    start.current = null;
    setDraft(undefined);
    selectRegion(region);
  }

  const editing = (area === "facecam" ? value?.facecam : value?.gameplay ?? (value && gameplayRegion(value))) ?? FULL_FRAME;
  const outlines = [
    { name: "Facecam", region: area === "facecam" && draft ? draft : value?.facecam, color: "var(--primary)" },
    { name: "Gameplay", region: area === "gameplay" && draft ? draft : value && gameplayRegion(value), color: "#4ade80" },
  ];

  return (
    <div className="mt-4 space-y-3 border-t border-border pt-4">
      <div className="flex items-start justify-between gap-4">
        <div className="grid gap-2">
          <Label htmlFor={id}>Facecam + gameplay</Label>
          <p className="text-xs text-muted-foreground">Stack separately cropped views of the same clip.</p>
        </div>
        <Switch id={id} checked={enabled} onCheckedChange={(next) => {
          onEnabled(next);
          if (next && !value) setArea("facecam");
          if (next && !frame && (clipId || sourceUrl || referenceUrl)) void loadFrame();
          if (!next) {
            request.current?.abort();
            setLoading(false);
          }
        }} />
      </div>
      {enabled && (
        <>
          {!clipId && <div className="space-y-2">
            {!sourceUrl && <div className="grid gap-2"><Label htmlFor={`${id}-source`}>Reference video URL</Label>
              <Input id={`${id}-source`} type="url" value={referenceUrl} onChange={(event) => setReferenceUrl(event.target.value)} placeholder="Paste a YouTube URL to position the facecam" /></div>}
            <p className="text-xs text-muted-foreground">Crop positions are saved with the preset. Load a frame or reference image to match the streamer’s layout. The initial template uses a top-left facecam.</p>
            <Label htmlFor={`${id}-image`}>Or use a reference image</Label>
            <Input id={`${id}-image`} type="file" accept="image/png,image/jpeg,image/webp" onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              if (file.size > 10 * 1024 * 1024) { setError("Choose an image smaller than 10 MB."); return; }
              request.current?.abort();
              const controller = new AbortController(); request.current = controller; setLoading(false);
              const url = URL.createObjectURL(file);
              try {
                const image = new window.Image(); image.src = url; await image.decode();
                if (controller.signal.aborted) { URL.revokeObjectURL(url); return; }
                const aspect = image.naturalWidth / image.naturalHeight;
                if (aspect < 0.2 || aspect > 8) throw new Error("Use an image with the same aspect ratio as the source video.");
                setFrame({ url, aspect }); setError("");
                if (currentValue.current && Math.abs(currentValue.current.sourceAspect - aspect) > 0.000001) onChange({ ...currentValue.current, sourceAspect: aspect });
              } catch { URL.revokeObjectURL(url); setError("Could not load this reference image."); }
            }} />
          </div>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant={area === "facecam" ? "secondary" : "outline"} className="min-h-11"
              aria-pressed={area === "facecam"} onClick={() => setArea("facecam")}>Draw facecam</Button>
            <Button type="button" variant={area === "gameplay" ? "secondary" : "outline"} className="min-h-11"
              aria-pressed={area === "gameplay"} disabled={!value} onClick={() => setArea("gameplay")}>Draw gameplay</Button>
            <Button type="button" variant="ghost" className="min-h-11" disabled={loading || (!clipId && !sourceUrl && !referenceUrl.trim())} onClick={loadFrame}>
              {loading ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
              {loading ? "Loading frame…" : frame ? "New frame" : "Get frame"}
            </Button>
          </div>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          {frame && (
            <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_7.5rem]">
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {area === "facecam"
                    ? "Drag a box around the facecam. Gameplay uses the largest area outside it."
                    : "Drag a box around the gameplay you want to keep."}
                </p>
                <div className="relative touch-none select-none overflow-hidden rounded-lg bg-black"
                  style={{ aspectRatio: frame.aspect, cursor: "crosshair" }}
                  onPointerDown={(event) => {
                    if (event.button !== 0 || !event.isPrimary) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    start.current = point(event);
                  }}
                  onPointerMove={(event) => {
                    if (start.current && event.isPrimary) setDraft(rectangle(start.current, point(event)));
                  }}
                  onPointerUp={(event) => { if (event.isPrimary) finishDrag(event); }}
                  onPointerCancel={() => { start.current = null; setDraft(undefined); }}>
                  <Image src={frame.url} alt="Source frame for drawing crop regions" fill unoptimized draggable={false} />
                  {outlines.map(({ name, region, color }) => region && (
                    <div key={name} className="pointer-events-none absolute border-2"
                      style={{ borderColor: color, left: `${region.x * 100}%`, top: `${region.y * 100}%`,
                        width: `${region.width * 100}%`, height: `${region.height * 100}%` }}>
                      <span className="absolute left-0 top-0 bg-black/85 px-1 text-[11px] font-medium text-white">{name}</span>
                    </div>
                  ))}
                </div>
                <details>
                  <summary className="cursor-pointer py-2 text-xs font-medium">Enter crop coordinates (%)</summary>
                  <div className="grid grid-cols-2 gap-2">
                    {([["x", "Left"], ["y", "Top"], ["width", "Width"], ["height", "Height"]] as const).map(([key, label]) => (
                      <Label key={key} className="grid gap-1">
                        {label}
                        <Input key={`${area}-${editing[key]}`} type="number" min={0} max={100} step={0.1}
                          defaultValue={Number((editing[key] * 100).toFixed(1))}
                          onBlur={(event) => {
                            const entered = event.currentTarget.valueAsNumber;
                            if (entered === Number((editing[key] * 100).toFixed(1))) return;
                            selectRegion({ ...editing, [key]: entered / 100 });
                          }}
                          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />
                      </Label>
                    ))}
                  </div>
                </details>
              </div>
              {value && (
                <div className="mx-auto w-28">
                  <p className="mb-2 text-xs text-muted-foreground">Vertical preview</p>
                  <div className="relative aspect-[9/16] overflow-hidden rounded-lg border border-border">
                    <SplitScreenLayout layout={value} renderSource={(style) => (
                      <Image src={frame.url} alt="" width={960} height={540} unoptimized style={style} />
                    )} />
                  </div>
                </div>
              )}
            </div>
          )}
          {value && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="min-h-11"
                onClick={() => onChange({ ...value, gameplayOnTop: !value.gameplayOnTop })}>
                {value.gameplayOnTop ? "Gameplay on top" : "Facecam on top"} · Swap
              </Button>
              <Button type="button" variant="outline" className="min-h-11"
                aria-pressed={value.fillGameplay}
                onClick={() => onChange({ ...value, fillGameplay: !value.fillGameplay })}>
                {value.fillGameplay ? "Fill gameplay" : "Fit gameplay"}
              </Button>
              {value.gameplay && <Button type="button" variant="ghost" className="min-h-11"
                onClick={() => onChange({ ...value, gameplay: null })}>Reset gameplay crop</Button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
