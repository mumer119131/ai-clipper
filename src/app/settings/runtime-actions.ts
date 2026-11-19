"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { MAX_DOWNLOADS, MAX_RENDERERS } from "@/lib/runtime-settings";
export async function saveRuntimeSettings(downloadConcurrency: number, renderConcurrency: number) {
  if (!Number.isInteger(downloadConcurrency) || downloadConcurrency < 1 || downloadConcurrency > MAX_DOWNLOADS || !Number.isInteger(renderConcurrency) || renderConcurrency < 1 || renderConcurrency > MAX_RENDERERS) return { ok: false, message: "Choose valid download and renderer limits." };
  await db.systemSettings.upsert({ where: { id: "default" }, create: { id: "default", downloadConcurrency, renderConcurrency }, update: { downloadConcurrency, renderConcurrency } });
  revalidatePath("/settings");
  return { ok: true, message: "Processing limits saved. They apply when the next render batch starts." };
}
