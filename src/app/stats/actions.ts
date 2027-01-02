"use server";

import { Prisma } from "@prisma/client";
import { getCreatorChannels } from "@/lib/creator-channels";
import { db } from "@/lib/db";
import { statsPresetSchema, type StudioKind, type StatsStyle } from "@/lib/stats";

async function scope(channelId: string, kind: StudioKind) {
  const { active } = await getCreatorChannels();
  if (channelId !== active.id || !["scale", "elimination", "map", "quiz", "battle", "race", "tower"].includes(kind)) throw Error("Refresh the current channel.");
  return { creatorChannelId: active.id, studio: kind };
}

export async function listStatsPresets(channelId: string, kind: StudioKind) {
  return db.statsPreset.findMany({ where: await scope(channelId, kind),
    orderBy: { nameKey: "asc" }, select: { id: true, name: true } });
}

export async function readStatsPreset(channelId: string, kind: StudioKind, id: string) {
  if (typeof id !== "string" || !id) return null;
  const preset = await db.statsPreset.findFirst({ where: { ...await scope(channelId, kind), id } });
  return preset ? statsPresetSchema(kind).parse(JSON.parse(preset.settings)) : null;
}

export async function saveStatsPreset(channelId: string, kind: StudioKind, id: string | null, name: string, input: StatsStyle) {
  const where = await scope(channelId, kind);
  const label = typeof name === "string" ? name.trim() : "";
  const parsed = statsPresetSchema(kind).safeParse(input);
  if (!label || label.length > 60 || !parsed.success) return { error: "Check your settings and preset name." } as const;
  const data = { name: label, nameKey: label.toLowerCase(), settings: JSON.stringify(parsed.data) };
  const select = { id: true, name: true } as const;
  try {
    const preset = id
      ? await db.statsPreset.update({ where: { id, ...where }, data, select })
      : await db.statsPreset.create({ data: { ...data, ...where }, select });
    return { preset } as const;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "That name is taken. Choose another or update the saved preset." } as const;
    }
    throw e;
  }
}

export async function deleteStatsPreset(channelId: string, kind: StudioKind, id: string) {
  if (typeof id !== "string" || !id) throw Error("Choose a preset.");
  await db.statsPreset.delete({ where: { id, ...await scope(channelId, kind) } });
}
