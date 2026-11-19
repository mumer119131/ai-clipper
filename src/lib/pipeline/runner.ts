import { hasNarration } from "@/lib/opening";
import type { Clip, Job, Video } from "@prisma/client";
import { access, rename, rm } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { defaultProvider, modelFor } from "@/lib/ai/providers";
import { fetchYoutubeTranscript } from "./transcript";
import { findHighlights } from "./highlights";
import { clipFilePath, downloadSegment, isRenderedPath } from "./download";
import { IncompleteClipMedia, verifyClipMedia } from "./clip-media";
import { clipDownloadProgress } from "./download-progress";
import { clipWords } from "./captions";
import { mixMusicInPlace, resolveMusicTrack } from "./music";
import { renderClip, renderedFilePath, renderStyleOptions } from "./render";
import { detectFaceTrack } from "./faces";
import { detectClipEffects, listEffects, mixEffectsInPlace, type EffectPlacement } from "./effects";
import { effectiveClipSettings, parseSettings } from "@/lib/generation-settings";
import { readAutopilotRun, selectAutopilotClips } from "@/lib/autopilot";
import type { Segment } from "./types";
import { inspectExport } from "./quality-check";
import type { QualityReport, RenderSnapshot } from "../quality";

// The renderer fetches raw clips over HTTP — always hit the app locally inside
// the container, never the public domain (APP_URL, which is used for OAuth).
const RENDER_BASE = process.env.INTERNAL_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;

const ANALYSIS_STAGES = new Set(["ingest", "transcript", "highlights"]);
const configuredDownloads = Number(process.env.DOWNLOAD_CONCURRENCY);
const DOWNLOAD_CONCURRENCY = Number.isFinite(configuredDownloads) && configuredDownloads >= 1
  ? Math.min(8, Math.floor(configuredDownloads))
  : Math.min(3, Math.max(2, Math.floor(availableParallelism() / 2)));

async function update(
  jobId: string,
  data: { stage?: string; status?: string; progress?: number; error?: string | null },
  logMessage?: string,
  client: Pick<typeof db, "job"> = db,
) {
  const patch: Record<string, unknown> = { ...data };
  if (logMessage) {
    const job = await client.job.findUnique({ where: { id: jobId }, select: { logs: true, stage: true } });
    const logs = JSON.parse(job?.logs ?? "[]");
    logs.push({ ts: Date.now(), stage: data.stage ?? job?.stage, message: logMessage });
    patch.logs = JSON.stringify(logs.slice(-200));
  }
  await client.job.update({ where: { id: jobId }, data: patch });
}

async function loadSegments(video: Video): Promise<Segment[]> {
  const existing = await db.transcript.findFirst({ where: { videoId: video.id } });
  if (existing) return JSON.parse(existing.segments);

  const transcript = await fetchYoutubeTranscript(video.url);
  await db.transcript.create({
    data: {
      videoId: video.id,
      source: transcript.source,
      language: transcript.language,
      segments: JSON.stringify(transcript.segments),
    },
  });
  return transcript.segments;
}

export async function processJob(jobId: string): Promise<void> {
  const claim = await db.job.updateMany({
    where: { id: jobId, status: "queued" },
    data: { status: "running" },
  });
  if (!claim.count) return;
  const job = await db.job.findUnique({ where: { id: jobId }, include: { video: true } });
  if (!job) return;

  try {
    if (ANALYSIS_STAGES.has(job.stage)) {
      await runAnalysis(job, job.video);
    } else {
      await runFinalize(job, job.video);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.$transaction(async (tx) => {
      await update(jobId, { status: "failed", error: message.slice(0, 1000) }, `Failed: ${message.slice(0, 200)}`, tx);
      await tx.video.update({ where: { id: job.video.id }, data: { status: "failed" } });
    });
  }
}

/** Ingest → transcript → AI suggestions, then pause for the user's review. */
async function runAnalysis(job: Job, video: Video): Promise<void> {
  const jobId = job.id;
  const settings = parseSettings(video.settings);
  const autopilot = readAutopilotRun(video.autopilot);

  await update(jobId, { status: "running", stage: "ingest", progress: 1 }, `Processing "${video.title}"`);

  await update(jobId, { stage: "transcript", progress: 0 }, "Fetching captions from YouTube");
  const segments = await loadSegments(video);
  await update(jobId, { progress: 1 }, `Transcript ready (${segments.length} caption lines)`);

  // Self clip finder: pause and let the user run the prompt in their own AI.
  if (settings.clipFinder === "self") {
    await db.$transaction(async (tx) => {
      await update(
        jobId,
        { stage: "manual", status: "awaiting", progress: 0 },
        "Transcript ready — paste it into your own AI to find clips",
        tx,
      );
      await tx.video.update({ where: { id: video.id }, data: { status: "review" } });
    });
    return;
  }

  const provider = await defaultProvider();
  if (!provider) throw new Error("No AI provider configured. Add one in Settings.");
  const creatorChannel = await db.creatorChannel.findUnique({ where: { id: video.creatorChannelId }, select: { contentContext: true } });
  await update(
    jobId,
    { stage: "highlights", progress: 0 },
    `Scanning transcript with ${provider.name} (${provider.model})`,
  );

  const specs = await findHighlights({
    model: modelFor(provider),
    local: provider.kind === "ollama",
    segments,
    context: { ...video, contentContext: creatorChannel?.contentContext },
    videoDuration: video.duration,
    minLength: settings.minLength,
    maxLength: settings.maxLength,
    clipCount: settings.clipCount,
    narration: hasNarration(settings.opening),
    allowEmpty: Boolean(autopilot),
    onProgress: (done, total) => update(jobId, { progress: done / total }),
  });
  const selected = autopilot
    ? selectAutopilotClips(specs, settings.clipCount === "auto" ? 3 : settings.clipCount, autopilot.minimumScore)
    : specs;

  await db.$transaction(async (tx) => {
    // Keep clips that have already been reviewed or rendered.
    await tx.clip.deleteMany({ where: { videoId: video.id, status: "suggested" } });
    await tx.clip.createMany({
      data: selected.map((spec) => ({
        videoId: video.id,
        start: spec.start,
        end: spec.end,
        title: spec.title,
        hook: spec.hook,
        reason: spec.reason,
        category: spec.category,
        score: spec.score,
        hashtags: JSON.stringify(spec.hashtags),
        ytTitle: spec.ytTitle,
        ytDescription: spec.ytDescription,
        status: autopilot ? "approved" : "suggested",
      })),
    });
    if (autopilot) {
      await update(jobId, selected.length
        ? { stage: "finalize", status: "queued", progress: 0 }
        : { stage: "done", status: "done", progress: 1 },
      selected.length ? `Autopilot selected ${selected.length} clip(s)` : "No clips met the Autopilot criteria.", tx);
      await tx.video.update({ where: { id: video.id }, data: { status: selected.length ? "processing" : "ready" } });
      return;
    }
    await update(
      jobId,
      { stage: "review", status: "awaiting", progress: 0 },
      `AI suggested ${specs.length} clip(s) — waiting for your review`,
      tx,
    );
    await tx.video.update({ where: { id: video.id }, data: { status: "review" } });
  });
}

/** Download + render every approved clip that still needs work. */
async function runFinalize(job: Job, video: Video): Promise<void> {
  const jobId = job.id;
  const settings = parseSettings(video.settings);
  const autopilot = readAutopilotRun(video.autopilot);
  const segments = await loadSegments(video);

  const clips: Clip[] = await db.clip.findMany({
    where: { videoId: video.id, status: { in: ["approved", "rendering"] } },
    orderBy: { start: "asc" },
  });
  const alreadyFinished = clips.length === 0 && job.stage === "render" &&
    await db.clip.count({ where: { videoId: video.id, status: "done" } });
  if (clips.length === 0 && !alreadyFinished) {
    throw new Error("No approved clips to render. Approve at least one clip first.");
  }

  async function prepareClip(clip: Clip): Promise<void> {
    if (clip.rawPath && await access(clip.rawPath).then(() => true, () => false)) {
      try {
        await verifyClipMedia(clip.rawPath, clip.end - clip.start, "Downloaded clip");
        return;
      } catch (error) {
        if (!(error instanceof IncompleteClipMedia)) throw error;
        await update(jobId, {}, `Redownloading "${clip.title}". ${error.message}`);
      }
    }

    const outPath = clipFilePath(video.id, clip.id);
    await downloadSegment({
      url: video.url,
      start: clip.start,
      end: clip.end,
      outPath,
      onProgress: (percent) => clipDownloadProgress.set(clip.id, { stage: "downloading", percent }),
    });
    await db.clip.update({
      where: { id: clip.id },
      data: {
        rawPath: outPath,
        filePath: isRenderedPath(clip.filePath) ? clip.filePath : outPath,
        cropTrack: null,
        status: "rendering",
      },
    });
    clip.rawPath = outPath;
    clip.cropTrack = null;
  }

  // Sound-effects palette + model (only if enabled and effects exist)
  const effectPalette = clips.length > 0 && settings.soundEffects ? await listEffects() : [];
  const effectNames = effectPalette.map((e) => e.name);
  const provider = effectNames.length > 0 ? await defaultProvider() : null;
  const fxModel = provider ? modelFor(provider) : null;

  async function renderPreparedClip(clip: Clip, index: number): Promise<void> {
    if (!clip.rawPath) throw new Error("The source clip has not been downloaded.");
    const outPath = renderedFilePath(video.id, clip.id);
    const pendingPath = outPath.replace(/\.mp4$/, ".pending.mp4");
    const words = clipWords(segments, clip.start, clip.end);
    // Per-clip style overrides (edited from the clip card) win over the video's.
    const cs = effectiveClipSettings(settings, clip.settings);
    await update(
      jobId,
      { stage: "render", progress: index / clips.length },
      `Rendering clip ${index + 1}/${clips.length}: "${clip.title}"`,
    );

    // Run face detection for the effective clip style and reuse any saved track.
    const trackFaces = cs.cropMode === "face" && !cs.splitScreen;
    const savedTrack = trackFaces && clip.cropTrack ? JSON.parse(clip.cropTrack) : null;
    let cropTrack = savedTrack?.version === 2 ? savedTrack.track : null;
    if (trackFaces && savedTrack?.version !== 2 && clip.rawPath) {
      const track = await detectFaceTrack(clip.rawPath);
      cropTrack = track ? { width: track.width, height: track.height, track: track.track } : null;
      await db.clip.update({ where: { id: clip.id }, data: { cropTrack: JSON.stringify({ version: 2, track: cropTrack }) } });
    }

    // Decide sound-effect placements (reuse stored ones on a re-render)
    let placements: EffectPlacement[] = [];
    if (fxModel) {
      if (clip.effects) {
        placements = JSON.parse(clip.effects);
      } else {
        placements = await detectClipEffects({
          model: fxModel,
          local: provider!.kind === "ollama",
          effectNames,
          words,
          duration: clip.end - clip.start,
          title: clip.title,
        });
        await db.clip.update({ where: { id: clip.id }, data: { effects: JSON.stringify(placements) } });
        if (placements.length > 0) {
          await update(jobId, {}, `Added ${placements.length} sound effect(s) to "${clip.title}"`);
        }
      }
    }

    let progressWrite = Promise.resolve();
    let quality: QualityReport;
    let snapshot: RenderSnapshot;
    try {
      if (hasNarration(cs.opening)) await update(jobId, {}, `Preparing narration for "${clip.title}"`);
      const introDuration = await renderClip({
        rawPath: clip.rawPath,
        videoSrc: `${RENDER_BASE}/api/clips/${clip.id}/raw`,
        durationSec: clip.end - clip.start,
        ...renderStyleOptions(cs, clip, segments),
        words,
        cropTrack,
        concurrency: settings.renderConcurrency,
        outPath: pendingPath,
        onProgress: (p) => {
          clipDownloadProgress.set(clip.id, {
            stage: "rendering",
            percent: Math.max(0, Math.min(99, Math.floor(p * 100))),
          });
          progressWrite = progressWrite
            .then(() => update(jobId, { progress: (index + p) / clips.length }))
            .catch((err) => console.error("[render] progress update failed:", err));
        },
      });
      clipDownloadProgress.set(clip.id, { stage: "finalizing" });
      const musicTrack = await resolveMusicTrack(cs.music);
      if (musicTrack) await mixMusicInPlace(pendingPath, musicTrack, introDuration);
      if (placements.length > 0) {
        await mixEffectsInPlace(pendingPath, placements.map((p) => ({ ...p, time: p.time + introDuration })));
      }
      await verifyClipMedia(pendingPath, clip.end - clip.start + introDuration, "Export");
      const options = renderStyleOptions(cs, clip, segments);
      snapshot = { settings: cs, duration: clip.end - clip.start + introDuration, introDuration,
        coldOpen: options.coldOpen ?? null, renderedAt: new Date().toISOString(), title: options.hook };
      await update(jobId, {}, `Checking export quality for "${clip.title}"`);
      quality = await inspectExport({ file: pendingPath, clip, segments, snapshot });
      // Keep the previous export available until the replacement is complete.
      await rename(pendingPath, outPath);
    } finally {
      await progressWrite;
      await rm(pendingPath, { force: true }).catch(() => {});
    }
    await db.$transaction(async (tx) => {
      await tx.clip.update({ where: { id: clip.id }, data: { filePath: outPath, status: "done",
        renderVersion: randomUUID(), renderSnapshot: JSON.stringify(snapshot), qualityReport: JSON.stringify(quality),
        qualityStatus: quality.technicalFailure ? "failed" : quality.issues.length ? "review" : "passed",
        qualityReviewedAt: null,
      } });
      if (autopilot && !clip.youtubeId) {
        await tx.youtubeUpload.upsert({
          where: { clipId: clip.id },
          create: { clipId: clip.id, channelId: autopilot.channelId, mode: autopilot.mode },
          update: {},
        });
      }
    });
  }

  if (clips.length > 0) {
    await update(
      jobId,
      { status: "running", stage: "download", progress: 0 },
      `Preparing ${clips.length} approved clip(s) for export`,
    );

    const failures: string[] = [];
    let nextDownload = 0;
    let renderIndex = 0;
    let renderQueue = Promise.resolve();

    function recordFailure(clip: Clip, err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      failures.push(`"${clip.title}": ${message}`);
      clipDownloadProgress.set(clip.id, { stage: "failed" });
    }

    async function downloadClips() {
      while (nextDownload < clips.length) {
        const clip = clips[nextDownload++];
        clipDownloadProgress.set(clip.id, { stage: "downloading", percent: null });
        try {
          await prepareClip(clip);
        } catch (err) {
          recordFailure(clip, err);
          continue;
        }

        // Queue in download completion order so a slow cut never blocks a ready one.
        clipDownloadProgress.set(clip.id, { stage: "waiting-to-render" });
        renderQueue = renderQueue.then(async () => {
          clipDownloadProgress.set(clip.id, { stage: "rendering", percent: null });
          try {
            await renderPreparedClip(clip, renderIndex++);
            clipDownloadProgress.delete(clip.id);
          } catch (err) {
            recordFailure(clip, err);
          }
        });
      }
    }

    try {
      await Promise.all(Array.from({ length: Math.min(DOWNLOAD_CONCURRENCY, clips.length) }, downloadClips));
      await renderQueue;
    } finally {
      for (const clip of clips) clipDownloadProgress.delete(clip.id);
    }
    if (failures.length > 0) {
      throw new Error(`${failures.length} clip(s) could not be exported. ${failures[0]}`);
    }
  }

  await db.$transaction(async (tx) => {
    const pending = await tx.clip.count({ where: { videoId: video.id, status: "approved" } });
    if (pending > 0) {
      await update(jobId, { stage: "finalize", status: "queued", progress: 0 }, "Queued clips will render next", tx);
      return;
    }
    await update(jobId, { stage: "done", status: "done", progress: 1 }, "All approved clips ready", tx);
    await tx.video.update({ where: { id: video.id }, data: { status: "ready" } });
  });
}
