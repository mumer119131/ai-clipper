import { z } from "zod";

export type OpenRouterFreeModel = {
  id: string;
  name: string;
  contextLength: number;
  structured: boolean;
};

const catalogSchema = z.object({
  data: z.array(z.object({
    id: z.string(),
    name: z.string(),
    context_length: z.number().optional(),
    architecture: z.object({
      input_modalities: z.array(z.string()).optional(),
      output_modalities: z.array(z.string()).optional(),
    }).optional(),
    pricing: z.object({
      prompt: z.union([z.string(), z.number()]).optional(),
      completion: z.union([z.string(), z.number()]).optional(),
    }).optional(),
    supported_parameters: z.array(z.string()).optional(),
  })),
});

export async function fetchOpenRouterFreeModels(): Promise<OpenRouterFreeModel[]> {
  const response = await fetch("https://openrouter.ai/api/v1/models", {
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("OpenRouter model catalog is unavailable.");

  const { data } = catalogSchema.parse(await response.json());
  return data
    .filter((model) =>
      model.id.endsWith(":free") &&
      model.architecture?.input_modalities?.includes("text") &&
      model.architecture.output_modalities?.includes("text") &&
      Number(model.pricing?.prompt) === 0 &&
      Number(model.pricing?.completion) === 0,
    )
    .map((model) => ({
      id: model.id,
      name: model.name.replace(/\s*\(free\)$/i, ""),
      contextLength: model.context_length ?? 0,
      structured: model.supported_parameters?.includes("structured_outputs") ?? false,
    }))
    .sort((a, b) => Number(b.structured) - Number(a.structured) || a.name.localeCompare(b.name));
}
