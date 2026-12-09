import { db } from "./db";
import { exportQualityStatus, qualityAllowsUpload, readRenderSnapshot } from "./quality";
import { inspectExport } from "./pipeline/quality-check";
import type { Segment } from "./pipeline/types";

const running = new Map<string, Promise<void>>();

export async function ensureClipQuality(id: string) {
  const existing = running.get(id);
  if (existing) return existing;
  const work = (async () => {
    const clip = await db.clip.findUnique({ where: { id }, include: { video: { select: { transcripts: { take: 1 } } } } });
    if (!clip || clip.status !== "done" || !clip.filePath || clip.qualityStatus !== "pending") return;
    const segments = JSON.parse(clip.video.transcripts[0]?.segments ?? "[]") as Segment[];
    const snapshot = readRenderSnapshot(clip.renderSnapshot);
    const report = await inspectExport({ file: clip.filePath, clip, segments, snapshot });
    await db.clip.updateMany({
      where: { id, renderVersion: clip.renderVersion, status: "done", qualityStatus: "pending" },
      data: { qualityReport: JSON.stringify(report), qualityStatus: exportQualityStatus(report, snapshot?.settings.skipManualReview === true) },
    });
  })();
  running.set(id, work);
  try { await work; } finally { running.delete(id); }
}

export async function requireQualityApproval(id: string) {
  await ensureClipQuality(id);
  const clip = await db.clip.findUnique({ where: { id }, select: { qualityStatus: true, status: true } });
  if (!clip || clip.status !== "done" || !qualityAllowsUpload(clip.qualityStatus)) {
    throw new Error("This export needs a quality review. Open Quality review before uploading.");
  }
}

export async function processQualityReview() {
  if (await db.job.count({ where: { status: "running" } })) return false;
  const clip = await db.clip.findFirst({
    where: { status: "done", qualityStatus: "pending", filePath: { contains: "renders" },
      OR: [{ youtubeId: null }, { tiktokStatus: "scheduled" }, { metaPosts: { some: { status: "queued" } } }] },
    orderBy: { updatedAt: "asc" }, select: { id: true },
  });
  if (!clip) return false;
  await ensureClipQuality(clip.id);
  return true;
}
