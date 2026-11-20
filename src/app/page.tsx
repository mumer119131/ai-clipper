import os from "node:os";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Captions, Film, FolderOpen, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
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
          Original footage <span className="ml-auto font-mono text-[10px]">16:9</span>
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
            Your story.<br /><span className="text-primary">Reframed.</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 border-t border-border px-2.5 py-2 text-xs text-foreground">
          <Captions className="size-3.5 shrink-0 text-primary" aria-hidden />
          Ready for the feed
        </div>
      </div>
    </figure>
  );
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ preset?: string | string[] }> }) {
  const { active } = await getCreatorChannels();
  const [providerCount, musicTracks, effects, recentProjects, account, presets, query, projectCount, exportCount, reviewCount] = await Promise.all([
    db.aiProvider.count(),
    listMusicTracks(),
    listEffects(),
    db.video.findMany({
      where: { creatorChannelId: active.id, sourceType: "clipper" },
      orderBy: { updatedAt: "desc" },
      take: 3,
      select: { id: true, title: true, channel: true, duration: true, thumbnail: true, status: true, _count: { select: { clips: true } } },
    }),
    getConnectedAccount(active.id),
    listGenerationPresets(),
    searchParams,
    db.video.count({ where: { creatorChannelId: active.id, sourceType: "clipper" } }),
    db.clip.count({ where: { video: { creatorChannelId: active.id, sourceType: "clipper" }, status: "done", filePath: { contains: "renders" } } }),
    db.clip.count({ where: { video: { creatorChannelId: active.id, sourceType: "clipper" }, status: "done", qualityStatus: { in: ["pending", "review", "failed"] },
      OR: [{ youtubeId: null }, { tiktokStatus: "scheduled" }, { qualityStatus: { in: ["review", "failed"] } }] } }),
  ]);
  const selectedPreset = presets.find(({ id }) => id === query.preset);

  return (
    <div className="workspace-page">
      <PageHeader eyebrow="Your creative workspace" title="Make the most of every moment." description={<>Find, shape, and publish your next great clip. You’re creating for <span className="font-medium text-foreground">{active.name}</span>.</>} />
      <div className="mb-6 grid grid-cols-3 gap-2 sm:mb-8 sm:gap-3">
        {[{ label: "Projects", value: projectCount, icon: FolderOpen, href: "/library" },
          { label: "Exports", value: exportCount, icon: Film, href: "/library" },
          { label: "To review", value: reviewCount, icon: ShieldCheck, href: "/review" }].map(({ label, value, icon: Icon, href }) =>
          <Link key={label} href={href} className="metric-card p-3 sm:p-5 transition-colors hover:border-input focus-visible:outline-2 focus-visible:outline-ring">
            <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl sm:mt-3 sm:text-3xl font-semibold tracking-tight tabular-nums">{value.toLocaleString()}</p></div>
            <Icon className="hidden size-4.5 text-muted-foreground sm:block" aria-hidden />
          </Link>)}
      </div>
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
          <div><p className="eyebrow mb-2">Pick up where you left off</p><h2 id="recent-projects" className="text-lg font-semibold tracking-tight sm:text-xl">Recent projects</h2></div>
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
