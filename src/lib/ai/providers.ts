import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, type LanguageModel } from "ai";
import type { AiProvider } from "@prisma/client";
import { decrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { PROVIDER_PRESETS, type ProviderKind } from "@/lib/ai/presets";

export { PROVIDER_PRESETS, type ProviderKind };

export function modelFor(provider: AiProvider): LanguageModel {
  const apiKey = provider.apiKey ? decrypt(provider.apiKey) : undefined;

  switch (provider.kind as ProviderKind) {
    case "anthropic":
      return createAnthropic({ apiKey })(provider.model);
    case "openai":
      return createOpenAI({ apiKey, baseURL: provider.baseUrl || undefined })(provider.model);
    case "openrouter":
      if (!apiKey) throw new Error("Add an OpenRouter API key in Settings.");
      return createOpenAICompatible({
        name: "openrouter",
        baseURL: "https://openrouter.ai/api/v1",
        apiKey,
        supportsStructuredOutputs: true,
        transformRequestBody: (body) =>
          body.response_format?.type === "json_schema"
            ? { ...body, provider: { require_parameters: true } }
            : body,
      })(provider.model);
    case "ollama":
      // Ollama exposes an OpenAI-compatible endpoint at /v1
      return createOpenAICompatible({
        name: "ollama",
        baseURL: provider.baseUrl || "http://localhost:11434/v1",
      })(provider.model);
    default:
      throw new Error(`Unknown provider kind: ${provider.kind}`);
  }
}

export async function defaultProvider(): Promise<AiProvider | null> {
  return (
    (await db.aiProvider.findFirst({ where: { isDefault: true } })) ??
    (await db.aiProvider.findFirst({ orderBy: { createdAt: "asc" } }))
  );
}

export async function testProvider(provider: AiProvider): Promise<{ ok: boolean; message: string }> {
  try {
    const { text } = await generateText({
      model: modelFor(provider),
      prompt: 'Reply with the single word "ok".',
      maxOutputTokens: provider.kind === "openrouter" ? 256 : 16,
      abortSignal: AbortSignal.timeout(20_000),
    });
    if (!text.trim()) return { ok: false, message: "The model returned an empty reply." };
    return { ok: true, message: `Connected — model replied: "${text.trim().slice(0, 40)}"` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, message: message.slice(0, 300) };
  }
}
