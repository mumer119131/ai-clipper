export type ClipDownloadProgress =
  | { stage: "downloading" | "rendering"; percent: number | null }
  | { stage: "waiting-to-render" | "finalizing" | "failed" };

// The web routes and worker run in the same Node process, but Next.js can
// bundle them separately. Live progress can reset safely on a worker restart.
const runtime = globalThis as typeof globalThis & {
  aiClipperDownloadProgress?: Map<string, ClipDownloadProgress>;
};

export const clipDownloadProgress = runtime.aiClipperDownloadProgress ??=
  new Map<string, ClipDownloadProgress>();
