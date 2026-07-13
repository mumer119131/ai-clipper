"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { PROVIDER_PRESETS, testProvider, type ProviderKind } from "@/lib/ai/providers";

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
  if (!PROVIDER_PRESETS[input.kind]) return "Unknown provider type.";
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
    baseUrl: input.baseUrl?.trim() || null,
    isDefault: input.isDefault,
  };

  if (input.isDefault) {
    await db.aiProvider.updateMany({ data: { isDefault: false } });
  }

  if (input.id) {
    await db.aiProvider.update({
      where: { id: input.id },
      data: {
        ...data,
        // Only overwrite the stored key when a new one was typed
        ...(input.apiKey ? { apiKey: encrypt(input.apiKey) } : {}),
      },
    });
  } else {
    if (needsKey && !input.apiKey) return { ok: false, message: "API key is required for this provider." };
    const count = await db.aiProvider.count();
    await db.aiProvider.create({
      data: {
        ...data,
        apiKey: input.apiKey ? encrypt(input.apiKey) : null,
        isDefault: input.isDefault || count === 0, // first provider becomes default
      },
    });
  }

  revalidatePath("/settings");
  return { ok: true, message: "Provider saved." };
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
