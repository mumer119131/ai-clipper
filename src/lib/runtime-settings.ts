import { availableParallelism } from "node:os";
import { db } from "./db";

export const MAX_DOWNLOADS = 8;
export const MAX_RENDERERS = Math.min(4, availableParallelism());
export async function getRuntimeSettings() {
  const saved = await db.systemSettings.findUnique({ where: { id: "default" } });
  const downloadDefault = Number(process.env.DOWNLOAD_CONCURRENCY) || Math.min(3, Math.max(2, Math.floor(availableParallelism() / 2)));
  return {
    downloadConcurrency: Math.max(1, Math.min(MAX_DOWNLOADS, saved?.downloadConcurrency ?? downloadDefault)),
    renderConcurrency: Math.max(1, Math.min(MAX_RENDERERS, saved?.renderConcurrency ?? 1)),
  };
}
