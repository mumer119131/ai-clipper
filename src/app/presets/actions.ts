"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { COUNT_BOUNDS, parseSettings, type GenerationSettings } from "@/lib/generation-settings";

export async function saveGenerationPreset(id: string | null, name: string, settings: GenerationSettings) {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed || trimmed.length > 60) return { ok: false, message: "Enter a preset name between 1 and 60 characters." } as const;
  const safe = parseSettings(JSON.stringify(settings), COUNT_BOUNDS.max);
  const data = { name: trimmed, nameKey: trimmed.toLowerCase(), settings: JSON.stringify(safe) };

  try {
    const select = { id: true, name: true } as const;
    const saved = id
      ? await db.generationPreset.update({ where: { id }, data, select })
      : await db.generationPreset.create({ data, select });
    revalidatePath("/presets");
    revalidatePath("/");
    return { ok: true, preset: { ...saved, settings: safe } } as const;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return { ok: false, message: "A preset with this name already exists." } as const;
      if (error.code === "P2025") return { ok: false, message: "This preset was deleted. Save it as a new preset." } as const;
    }
    throw error;
  }
}

export async function deleteGenerationPreset(id: string) {
  await db.generationPreset.deleteMany({ where: { id } });
  revalidatePath("/presets");
  revalidatePath("/");
}
