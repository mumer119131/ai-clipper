import { availableParallelism } from "node:os";
import { db } from "@/lib/db";
import { listGenerationPresets } from "@/lib/generation-presets";
import { listEffects } from "@/lib/pipeline/effects";
import { listMusicTracks } from "@/lib/pipeline/music";
import { PresetLibrary } from "./preset-library";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

export default async function PresetsPage() {
  const [presets, providerCount, musicTracks, effects] = await Promise.all([
    listGenerationPresets(), db.aiProvider.count(), listMusicTracks(), listEffects(),
  ]);
  return (
    <div className="workspace-page">
      <PageHeader eyebrow="Your signature style" title="One look. Every clip." description="Create presets for your captions, voice, and layout. Switch styles without starting from scratch." />
      <PresetLibrary presets={presets} hasProvider={providerCount > 0} musicTracks={musicTracks}
        hasEffects={effects.length > 0} cpuThreads={availableParallelism()} />
    </div>
  );
}
