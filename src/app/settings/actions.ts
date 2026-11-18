"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { PROVIDER_PRESETS, testProvider, type ProviderKind } from "@/lib/ai/providers";
import { fetchOpenRouterFreeModels } from "@/lib/ai/openrouter-catalog";

export type ActionResult = { ok: boolean; message: string };

type ProviderInput = {
  id?: string;
  name: string;
  kind: ProviderKind;
  model: string;
  baseUrl?: string;
  apiKey?: string; // empty string = keep existing key on update
  isDefault: boolean;
};

function validate(input: ProviderInput): string | null {
  if (!input.name.trim()) return "Name is required.";
  if (!Object.hasOwn(PROVIDER_PRESETS, input.kind)) return "Unknown provider type.";
  if (!input.model.trim()) return "Model is required.";
  if (input.baseUrl && !/^https?:\/\//.test(input.baseUrl)) return "Base URL must start with http(s)://";
  return null;
}

export async function saveProvider(input: ProviderInput): Promise<ActionResult> {
  const error = validate(input);
  if (error) return { ok: false, message: error };

  const needsKey = PROVIDER_PRESETS[input.kind].needsKey;
  const data = {
    name: input.name.trim(),
    kind: input.kind,
    model: input.model.trim(),
    baseUrl: input.kind === "openrouter" ? null : input.baseUrl?.trim() || null,
    isDefault: input.isDefault,
  };

  const apiKey = input.apiKey?.trim();
  const result = await db.$transaction(async (tx) => {
    const existing = input.id ? await tx.aiProvider.findUnique({ where: { id: input.id } }) : null;
    if (input.id && !existing) return { ok: false, message: "Provider not found." };

    const storedKey = existing?.kind === input.kind ? existing.apiKey : null;
    if (needsKey && !apiKey && !storedKey) {
      return { ok: false, message: "API key is required for this provider." };
    }
    const encryptedKey = needsKey ? (apiKey ? encrypt(apiKey) : storedKey) : null;
    const isDefault = data.isDefault || (!existing && (await tx.aiProvider.count()) === 0);
    if (isDefault) await tx.aiProvider.updateMany({ data: { isDefault: false } });

    const values = { ...data, apiKey: encryptedKey, isDefault };
    if (existing) {
      await tx.aiProvider.update({ where: { id: existing.id }, data: values });
    } else {
      await tx.aiProvider.create({ data: values });
    }
    return { ok: true, message: "Provider saved." };
  });

  if (result.ok) revalidatePath("/settings");
  return result;
}

export async function deleteProvider(id: string): Promise<ActionResult> {
  const provider = await db.aiProvider.delete({ where: { id } });
  if (provider.isDefault) {
    const next = await db.aiProvider.findFirst({ orderBy: { createdAt: "asc" } });
    if (next) await db.aiProvider.update({ where: { id: next.id }, data: { isDefault: true } });
  }
  revalidatePath("/settings");
  return { ok: true, message: "Provider deleted." };
}

export async function setDefaultProvider(id: string): Promise<ActionResult> {
  await db.aiProvider.updateMany({ data: { isDefault: false } });
  await db.aiProvider.update({ where: { id }, data: { isDefault: true } });
  revalidatePath("/settings");
  return { ok: true, message: "Default provider updated." };
}

export async function testProviderAction(id: string): Promise<ActionResult> {
  const provider = await db.aiProvider.findUnique({ where: { id } });
  if (!provider) return { ok: false, message: "Provider not found." };
  return testProvider(provider);
}

export async function listOpenRouterFreeModels() {
  try {
    return { ok: true as const, models: await fetchOpenRouterFreeModels() };
  } catch {
    return { ok: false as const, message: "Couldn’t load OpenRouter’s free models." };
  }
}
