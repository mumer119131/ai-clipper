import { availableParallelism } from "node:os";
import { db } from "@/lib/db";
import { listGenerationPresets } from "@/lib/generation-presets";
import { listEffects } from "@/lib/pipeline/effects";
import { listMusicTracks } from "@/lib/pipeline/music";
import { PresetLibrary } from "./preset-library";

export const dynamic = "force-dynamic";

export default async function PresetsPage() {
  const [presets, providerCount, musicTracks, effects] = await Promise.all([
    listGenerationPresets(), db.aiProvider.count(), listMusicTracks(), listEffects(),
  ]);
  return (
    <div className="workspace-page">
      <h1 className="workspace-title text-3xl sm:text-4xl">Presets</h1>
      <p className="mt-2 text-sm text-muted-foreground">Save clip settings and reuse them when you start a project.</p>
      <PresetLibrary presets={presets} hasProvider={providerCount > 0} musicTracks={musicTracks}
        hasEffects={effects.length > 0} cpuThreads={availableParallelism()} />
    </div>
  );
}
