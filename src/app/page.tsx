import os from "node:os";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Captions, Film } from "lucide-react";
import { EmptyProjects, ProjectList } from "@/components/project-list";
import { db } from "@/lib/db";
import { listMusicTracks } from "@/lib/pipeline/music";
import { listEffects } from "@/lib/pipeline/effects";
import { ClipForm } from "./clip-form";
import { readAutopilot } from "@/lib/autopilot";
import { listGenerationPresets } from "@/lib/generation-presets";
import { getCreatorChannels } from "@/lib/creator-channels";
import { getConnectedAccount, isYoutubeConfigured } from "@/lib/youtube";

export const dynamic = "force-dynamic";

function ImportIllustration() {
  return (
    <figure
      aria-label="Example of an interview reframed from widescreen into a vertical clip with captions"
      className="relative isolate hidden h-[300px] min-w-0 lg:block"
    >
      <div className="preview-grid absolute -inset-4 -z-10" aria-hidden />
      <div className="absolute top-[22%] left-[2%] w-[76%] overflow-hidden rounded-xl border border-border bg-background shadow-soft">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs text-muted-foreground">
          <Film className="size-3.5" aria-hidden />
          Source · 16:9
        </div>
        <div className="relative aspect-video">
          <Image src="/studio-preview.webp" alt="" fill unoptimized className="object-cover" />
          <div className="absolute inset-y-0 left-[36%] w-[32%] border-x border-dashed border-primary/85 bg-primary/10" aria-hidden />
        </div>
      </div>
      <div className="absolute top-[4%] right-[3%] w-[35%] min-w-28 overflow-hidden rounded-2xl border border-primary/50 bg-background shadow-soft">
        <div className="relative aspect-[9/16] overflow-hidden bg-muted">
          <Image src="/studio-preview.webp" alt="" fill unoptimized className="object-cover object-[53%_center]" />
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-black/75 to-transparent" />
          <div className="absolute inset-x-2 bottom-[14%] text-center text-sm leading-snug font-extrabold text-white drop-shadow-md xl:text-base">
            Find your <span className="text-primary">story.</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 border-t border-border px-2.5 py-2 text-xs text-foreground">
          <Captions className="size-3.5 shrink-0 text-primary" aria-hidden />
          Clip · 9:16
        </div>
      </div>
    </figure>
  );
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ preset?: string | string[] }> }) {
  const { active } = await getCreatorChannels();
  const [providerCount, musicTracks, effects, recentProjects, account, presets, query] = await Promise.all([
    db.aiProvider.count(),
    listMusicTracks(),
    listEffects(),
    db.video.findMany({
      where: { creatorChannelId: active.id },
      orderBy: { updatedAt: "desc" },
      take: 3,
      select: { id: true, title: true, channel: true, duration: true, thumbnail: true, status: true, _count: { select: { clips: true } } },
    }),
    getConnectedAccount(active.id),
    listGenerationPresets(),
    searchParams,
  ]);
  const selectedPreset = presets.find(({ id }) => id === query.preset);

  return (
    <div className="workspace-page">
      <ClipForm
        key={`${active.id}:${selectedPreset?.id ?? "default"}`}
        creatorChannelId={active.id}
        presets={presets}
        initialPreset={selectedPreset}
        hasProvider={providerCount > 0}
        autopilotChannel={isYoutubeConfigured() && account?.channelId
          ? { id: account.channelId, creatorChannelId: active.id, title: account.channelTitle ?? "Connected channel", preset: readAutopilot(account.autopilotPreset) }
          : null}
        musicTracks={musicTracks}
        hasEffects={effects.length > 0}
        cpuThreads={os.cpus().length || 4}
        illustration={<ImportIllustration />}
      />

      <section aria-labelledby="recent-projects" className="mt-9 space-y-4 sm:mt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="recent-projects" className="text-lg font-semibold tracking-tight sm:text-xl">Recent projects</h2>
          {recentProjects.length > 0 && (
            <Link
              href="/library"
              className="inline-flex min-h-10 items-center gap-2 rounded-md text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              View library <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
        {recentProjects.length ? <ProjectList projects={recentProjects} /> : <EmptyProjects />}
      </section>
    </div>
  );
}
