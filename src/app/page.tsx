import os from "os";
import { db } from "@/lib/db";
import { ClipForm } from "./clip-form";
import { listMusicTracks } from "@/lib/pipeline/music";
import { listEffects } from "@/lib/pipeline/effects";
import { Captions, Music4, Scissors } from "lucide-react";

export const dynamic = "force-dynamic";

const steps = [
  {
    icon: Scissors,
    title: "AI finds the moments",
    text: "The transcript is scanned for funny, emotional, and insightful highlights.",
  },
  {
    icon: Captions,
    title: "Cut & captioned",
    text: "40–60s vertical clips with word-by-word animated captions.",
  },
  {
    icon: Music4,
    title: "Polished to publish",
    text: "Hook titles, music bed, and templates — ready for Shorts, TikTok, Reels.",
  },
];

export default async function HomePage() {
  const [providerCount, musicTracks, effects] = await Promise.all([
    db.aiProvider.count(),
    listMusicTracks(),
    listEffects(),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col px-4 py-12 md:px-8 md:py-20">
      <div className="mb-10 text-center">
        <span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          AI-powered clipping studio
        </span>
        <h1 className="text-balance text-3xl font-semibold tracking-tight md:text-4xl">
          Turn long videos into <span className="text-primary">viral-ready clips</span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-muted-foreground">
          Paste a YouTube link. AI finds the best moments, cuts them, and renders professional
          captioned clips.
        </p>
      </div>

      <ClipForm
        hasProvider={providerCount > 0}
        musicTracks={musicTracks}
        hasEffects={effects.length > 0}
        cpuThreads={os.cpus().length || 4}
      />

      <div className="mt-14 grid gap-4 sm:grid-cols-3">
        {steps.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-xl border border-border bg-card/60 p-5 shadow-soft">
            <span className="mb-3 flex size-9 items-center justify-center rounded-lg bg-secondary">
              <Icon className="size-4.5 text-info" aria-hidden />
            </span>
            <h2 className="text-sm font-semibold">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
