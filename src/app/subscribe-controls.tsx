"use client";
import { useEffect, useId, useState } from "react";
import { Play, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubscribeArtwork } from "@/components/subscribe-artwork";
import { SUBSCRIBE_STYLES, subscribeMotion, type SubscribeAnimation } from "@/lib/subscribe-animation";
import type { RenderStyle } from "@/lib/generation-settings";
import { cn } from "@/lib/utils";
export function SubscribeControls({ value, onChange }: { value: RenderStyle; onChange: (patch: Partial<RenderStyle>) => void }) {
  const id = useId(); const [replay, setReplay] = useState(0);
  return <fieldset className="min-w-0 rounded-xl border border-border p-4"><legend className="px-1 text-sm font-medium">End animation · Subscribe + Follow</legend>
    <p className="mb-4 text-xs leading-relaxed text-muted-foreground">An optional overlay in the final seconds. The video keeps playing and its duration stays the same.</p>
    <div role="group" aria-label="Subscribe animation" className="grid gap-3 sm:grid-cols-2">
      <button type="button" aria-pressed={value.subscribeAnimation === "none"} onClick={() => onChange({subscribeAnimation:"none"})} className={cn("min-h-28 rounded-xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-ring",value.subscribeAnimation === "none" ? "border-primary bg-primary/8" : "border-border hover:bg-muted/30")}><Ban className="mb-3 size-5 text-muted-foreground" aria-hidden /><span className="block text-sm font-medium">Off</span><span className="mt-1 block text-xs text-muted-foreground">Keep the original ending.</span></button>
      {SUBSCRIBE_STYLES.map(style => <button type="button" key={style.id} aria-pressed={value.subscribeAnimation === style.id} onClick={() => { onChange({subscribeAnimation:style.id}); setReplay(n=>n+1); }} className={cn("group min-w-0 rounded-xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-ring",value.subscribeAnimation === style.id ? "border-primary bg-primary/8" : "border-border hover:bg-muted/30")}>
        <div className="flex h-20 items-center overflow-hidden rounded-lg bg-linear-to-b from-slate-700 to-slate-950 px-2"><div className="w-full transition-transform group-hover:-translate-y-1 motion-reduce:transform-none"><SubscribeArtwork style={style.id} color={value.subscribeColor} handle={value.subscribeHandle} /></div></div><span className="mt-3 block text-sm font-medium">{style.name}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{style.description}</span>
      </button>)}
    </div>
    {value.subscribeAnimation !== "none" && <div className="mt-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor={`${id}-duration`}>Show for the final seconds</Label><Input id={`${id}-duration`} type="number" min={2} max={6} step={1} value={value.subscribeDuration} onChange={e=>onChange({subscribeDuration: Math.max(2,Math.min(6,Number(e.target.value)||3))})} /></div><div className="space-y-2"><Label htmlFor={`${id}-handle`}>Handle or short tagline (optional)</Label><Input id={`${id}-handle`} maxLength={40} value={value.subscribeHandle} placeholder="@yourchannel" onChange={e=>onChange({subscribeHandle:e.target.value})} /></div></div>
      <div className="flex flex-wrap items-center justify-between gap-3"><label htmlFor={`${id}-color`} className="flex min-h-11 items-center gap-3 text-sm">Accent color<input id={`${id}-color`} type="color" className="h-9 w-12 cursor-pointer rounded border border-input bg-transparent" value={value.subscribeColor} onChange={e=>onChange({subscribeColor:e.target.value})} /></label><Button type="button" variant="outline" onClick={()=>setReplay(n=>n+1)}><Play aria-hidden />Play animation</Button></div>
      <div role="img" aria-label={`${SUBSCRIBE_STYLES.find(s=>s.id===value.subscribeAnimation)?.name} subscribe and follow animation preview`} className="relative flex aspect-video items-end overflow-hidden rounded-xl border border-border bg-linear-to-br from-slate-700 to-slate-950 p-4 pb-6"><p className="absolute left-4 top-4 text-[10px] uppercase tracking-widest text-white/60">Animation preview · loops</p><AnimatedPreview key={`${value.subscribeAnimation}-${replay}`} style={value.subscribeAnimation} color={value.subscribeColor} handle={value.subscribeHandle} duration={value.subscribeDuration} /></div>
      <p className="text-xs text-muted-foreground">Both calls to action appear together, so the same export works on YouTube, Instagram, and Facebook. Apply or save the preset, then re-render existing clips to include it.</p>
    </div>}
  </fieldset>;
}

function AnimatedPreview({style,color,handle,duration}: {style: Exclude<SubscribeAnimation,"none">;color:string;handle:string;duration:number}) {
  const [progress,setProgress] = useState(0);
  useEffect(()=>{
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let request = 0; let start = performance.now();
    const frame = (now:number) => { setProgress(preference.matches ? 0.45 : ((now-start) % (duration*1000)) / (duration*1000)); if (!preference.matches) request=requestAnimationFrame(frame); };
    const changed = () => { cancelAnimationFrame(request); start=performance.now(); request=requestAnimationFrame(frame); };
    request=requestAnimationFrame(frame); preference.addEventListener("change",changed);
    return ()=>{cancelAnimationFrame(request);preference.removeEventListener("change",changed);};
  },[duration]);
  const motion=subscribeMotion(progress);
  return <div className="w-full" style={{opacity:motion.opacity,transform:style==="buttons"?`scale(${motion.scale})`:`translateY(${motion.lift/3}px)`,clipPath:style==="minimal"?`inset(0 ${Math.max(0,100-progress/0.25*100)}% 0 0)`:undefined}}><SubscribeArtwork style={style} handle={handle} color={color} tapped={motion.tapped} /></div>;
}
