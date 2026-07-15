import type { Clip, Job, Video } from "@prisma/client";
import { db } from "@/lib/db";
import { defaultProvider, modelFor } from "@/lib/ai/providers";
import { fetchYoutubeTranscript } from "./transcript";
import { findHighlights } from "./highlights";
import { clipFilePath, downloadSegment, isRenderedPath } from "./download";
import { clipWords } from "./captions";
import { mixMusicInPlace, resolveMusicTrack } from "./music";
import { renderClip, renderedFilePath } from "./render";
import { detectFaceTrack } from "./faces";
import { detectClipEffects, listEffects, mixEffectsInPlace, type EffectPlacement } from "./effects";
import { effectiveClipSettings, parseSettings } from "@/lib/generation-settings";
import type { Segment } from "./types";

// The renderer fetches raw clips over HTTP — always hit the app locally inside
// the container, never the public domain (APP_URL, which is used for OAuth).
const RENDER_BASE = process.env.INTERNAL_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;

const ANALYSIS_STAGES = new Set(["ingest", "transcript", "highlights"]);

async function update(
  jobId: string,
  data: { stage?: string; status?: string; progress?: number; error?: string | null },
  logMessage?: string,
) {
  const patch: Record<string, unknown> = { ...data };
  if (logMessage) {
    const job = await db.job.findUnique({ where: { id: jobId }, select: { logs: true, stage: true } });
    const logs = JSON.parse(job?.logs ?? "[]");
    logs.push({ ts: Date.now(), stage: data.stage ?? job?.stage, message: logMessage });
    patch.logs = JSON.stringify(logs.slice(-200));
  }
  await db.job.update({ where: { id: jobId }, data: patch });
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
    await update(jobId, { status: "failed", error: message.slice(0, 1000) }, `Failed: ${message.slice(0, 200)}`);
    await db.video.update({ where: { id: job.video.id }, data: { status: "failed" } });
  }
}

/** Ingest → transcript → AI suggestions, then pause for the user's review. */
async function runAnalysis(job: Job, video: Video): Promise<void> {
  const jobId = job.id;
  const settings = parseSettings(video.settings);

  await update(jobId, { status: "running", stage: "ingest", progress: 1 }, `Processing "${video.title}"`);

  await update(jobId, { stage: "transcript", progress: 0 }, "Fetching captions from YouTube");
  const segments = await loadSegments(video);
  await update(jobId, { progress: 1 }, `Transcript ready (${segments.length} caption lines)`);

  // Self clip finder: pause and let the user run the prompt in their own AI.
  if (settings.clipFinder === "self") {
    await update(
      jobId,
      { stage: "manual", status: "awaiting", progress: 0 },
      "Transcript ready — paste it into your own AI to find clips",
    );
    await db.video.update({ where: { id: video.id }, data: { status: "review" } });
    return;
  }

  const provider = await defaultProvider();
  if (!provider) throw new Error("No AI provider configured. Add one in Settings.");
  await update(
    jobId,
    { stage: "highlights", progress: 0 },
    `Scanning transcript with ${provider.name} (${provider.model})`,
  );

  const specs = await findHighlights({
    model: modelFor(provider),
    local: provider.kind === "ollama",
    segments,
    videoTitle: video.title,
    videoDuration: video.duration,
    minLength: settings.minLength,
    maxLength: settings.maxLength,
    clipCount: settings.clipCount,
    onProgress: (done, total) => update(jobId, { progress: done / total }),
  });

  // Replace suggestions from a previous analysis run
  await db.clip.deleteMany({ where: { videoId: video.id } });
  await db.clip.createMany({
    data: specs.map((spec) => ({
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
      status: "suggested",
    })),
  });

  await update(
    jobId,
    { stage: "review", status: "awaiting", progress: 0 },
    `AI suggested ${specs.length} clip(s) — waiting for your review`,
  );
  await db.video.update({ where: { id: video.id }, data: { status: "review" } });
}

/** Download + render every approved clip that still needs work. */
async function runFinalize(job: Job, video: Video): Promise<void> {
  const jobId = job.id;
  const settings = parseSettings(video.settings);
  const segments = await loadSegments(video);

  const clips: Clip[] = await db.clip.findMany({
    where: { videoId: video.id, status: { in: ["approved", "rendering"] } },
    orderBy: { start: "asc" },
  });
  if (clips.length === 0) {
    throw new Error("No approved clips to render. Approve at least one clip first.");
  }

  await update(jobId, { status: "running", stage: "download", progress: 0 });

  // ---- Download raw segments (only for clips that don't have one yet) ----
  const needDownload = clips.filter((c) => !c.rawPath);
  for (let i = 0; i < needDownload.length; i++) {
    const clip = needDownload[i];
    const outPath = clipFilePath(video.id, clip.id);
    await update(
      jobId,
      { progress: needDownload.length ? i / needDownload.length : 1 },
      `Downloading clip ${i + 1}/${needDownload.length}: "${clip.title}"`,
    );
    await downloadSegment({ url: video.url, start: clip.start, end: clip.end, outPath });
    clip.rawPath = outPath;

    let cropTrack: string | null = null;
    if (settings.cropMode === "face") {
      const track = await detectFaceTrack(outPath);
      if (track) cropTrack = JSON.stringify({ width: track.width, height: track.height, track: track.track });
    }
    clip.cropTrack = cropTrack;
    await db.clip.update({
      where: { id: clip.id },
      data: { rawPath: outPath, filePath: outPath, cropTrack, status: "rendering" },
    });
  }

  // ---- Render ----
  const needRender = clips.filter((c) => !isRenderedPath(c.filePath));
  await update(
    jobId,
    { stage: "render", progress: 0 },
    `Rendering ${needRender.length} vertical clip(s) with captions & effects`,
  );
  const musicTrack = await resolveMusicTrack(settings.music);
  if (musicTrack) await update(jobId, {}, `Music bed: ${musicTrack.split("/").pop()}`);

  // Sound-effects palette + model (only if enabled and effects exist)
  const effectPalette = settings.soundEffects ? await listEffects() : [];
  const effectNames = effectPalette.map((e) => e.name);
  const provider = effectNames.length > 0 ? await defaultProvider() : null;
  const fxModel = provider ? modelFor(provider) : null;

  for (let i = 0; i < needRender.length; i++) {
    const clip = needRender[i];
    const outPath = renderedFilePath(video.id, clip.id);
    const words = clipWords(segments, clip.start, clip.end);
    // Per-clip style overrides (edited from the clip card) win over the video's.
    const cs = effectiveClipSettings(settings, clip.settings);
    await update(
      jobId,
      { progress: i / needRender.length },
      `Rendering clip ${i + 1}/${needRender.length}: "${clip.title}"`,
    );

    // If this clip renders in face mode but has no pan track yet (e.g. it was
    // switched to face after download), detect one now from the raw segment.
    if (cs.cropMode === "face" && !clip.cropTrack && clip.rawPath) {
      const track = await detectFaceTrack(clip.rawPath);
      if (track) {
        clip.cropTrack = JSON.stringify({
          width: track.width,
          height: track.height,
          track: track.track,
        });
        await db.clip.update({ where: { id: clip.id }, data: { cropTrack: clip.cropTrack } });
      }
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

    await renderClip({
      videoSrc: `${RENDER_BASE}/api/clips/${clip.id}/raw`,
      durationSec: clip.end - clip.start,
      hook: clip.hook,
      words,
      template: cs.template,
      captionSize: cs.captionSize,
      cropTrack: clip.cropTrack ? JSON.parse(clip.cropTrack) : null,
      cropMode: cs.cropMode,
      concurrency: settings.renderConcurrency,
      watermark: cs.watermark,
      watermarkPosition: cs.watermarkPosition,
      watermarkSize: cs.watermarkSize,
      watermarkOpacity: cs.watermarkOpacity,
      outPath,
      onProgress: (p) => void update(jobId, { progress: (i + p) / needRender.length }),
    });
    if (musicTrack) await mixMusicInPlace(outPath, musicTrack);
    if (placements.length > 0) await mixEffectsInPlace(outPath, placements);
    await db.clip.update({ where: { id: clip.id }, data: { filePath: outPath, status: "done" } });
  }

  await update(jobId, { stage: "done", status: "done", progress: 1 }, "All approved clips ready");
  await db.video.update({ where: { id: video.id }, data: { status: "ready" } });
}
