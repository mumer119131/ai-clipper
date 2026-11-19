import { db } from "@/lib/db";
import { COUNT_BOUNDS, parseSettings, type GenerationSettings } from "@/lib/generation-settings";

export type GenerationPreset = { id: string; name: string; settings: GenerationSettings };

export async function listGenerationPresets(): Promise<GenerationPreset[]> {
  const rows = await db.generationPreset.findMany({
    orderBy: [{ nameKey: "asc" }, { id: "asc" }],
    select: { id: true, name: true, settings: true },
  });
  return rows.map((row) => ({ ...row, settings: { ...parseSettings(row.settings, COUNT_BOUNDS.max), presetName: row.name } }));
}
