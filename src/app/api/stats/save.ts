import { statsSeo } from "@/lib/stats-seo";
import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { renderedFilePath } from "@/lib/pipeline/render";
import { inspectExport } from "@/lib/pipeline/quality-check";
import { exportQualityStatus } from "@/lib/quality";
import { statsFps, statsFrames, type StudioData } from "@/lib/stats";
import type { StatsDelivery } from "@/lib/stats-delivery";

export async function saveStatsExport(data: StudioData, delivery: StatsDelivery, buffer: Buffer, signal: AbortSignal) {
  const videoId = "stats-" + delivery.requestId;
  const seo = delivery.youtube ?? statsSeo(data);
  const clipId = randomUUID();
  const file = renderedFilePath(videoId, clipId);
  const directory = path.dirname(file);
  const duration = statsFrames(data) / statsFps;
  await mkdir(path.dirname(directory), { recursive: true });
  // An exclusive render directory prevents resubmissions from replacing queued media.
  await mkdir(directory);
  try {
    await writeFile(file, buffer, { signal });
    const report = await inspectExport({ file, clip: { start: 0, end: duration }, segments: [], snapshot: null, stats: true });
    if (report.technicalFailure) throw new Error(report.technicalFailure);
    const qualityStatus = exportQualityStatus(report, false);
    signal.throwIfAborted();
    await db.video.create({ data: {
      id: videoId, creatorChannelId: delivery.channelId, sourceType: "stats", ytId: videoId, url: "trueScale" in data ? "/true-scale" : "elimination" in data ? "/elimination" : "map" in data ? "/conflict-map" : "quiz" in data ? "/higher-lower" : "rounds" in data ? "/battles" : "years" in data ? "/stats-over-time" : "/stats",
      title: data.title, channel: "trueScale" in data ? "True Scale" : "elimination" in data ? "Elimination Battle" : "map" in data ? "Conflict Map" : "quiz" in data ? "Higher or Lower" : "rounds" in data ? "Head-to-head battle" : "years" in data ? "Stats over time" : "Stats Short", duration: Math.ceil(duration), status: "ready",
      clips: { create: {
        id: clipId, title: data.title, ytTitle: seo.title, ytDescription: seo.description, hashtags: JSON.stringify(seo.tags), start: 0, end: duration,
        status: "done", filePath: file, renderVersion: randomUUID(), qualityStatus,
        qualityReport: JSON.stringify(report), qualityReviewedAt: new Date(),
      } },
    } });
    return { videoId, clipId, qualityStatus };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}
