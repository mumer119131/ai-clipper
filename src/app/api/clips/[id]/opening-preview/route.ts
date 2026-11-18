import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { db } from "@/lib/db";
import { effectiveClipSettings, parseSettings } from "@/lib/generation-settings";
import { OPENING_PREVIEW_SECONDS, suggestColdOpen } from "@/lib/opening";
import { clipWords } from "@/lib/pipeline/captions";
import { verifyClipMedia } from "@/lib/pipeline/clip-media";
import { downloadSegment, isRenderedPath } from "@/lib/pipeline/download";
import { detectFaceTrack } from "@/lib/pipeline/faces";
import { extractRenderSegment, renderClip, renderStyleOptions } from "@/lib/pipeline/render";
import type { Segment } from "@/lib/pipeline/types";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const patch = await req.json().catch(() => null);
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return Response.json({ error: "Opening settings are required." }, { status: 400 });
  }
  const clip = await db.clip.findUnique({
    where: { id },
    include: { video: { select: { ytId: true, settings: true, transcripts: { take: 1, select: { segments: true } } } } },
  });
  if (!clip) return Response.json({ error: "Clip not found." }, { status: 404 });
  const duration = clip.end - clip.start;
  if (!Number.isFinite(duration) || duration <= 0) {
    return Response.json({ error: "This clip has no source range to preview." }, { status: 422 });
  }

  const base = effectiveClipSettings(parseSettings(clip.video.settings), clip.settings);
  const style = effectiveClipSettings(base, JSON.stringify(patch));
  const transcript = clip.video.transcripts[0];
  const segments = transcript ? JSON.parse(transcript.segments) as Segment[] : [];
  const { coldOpen, ...options } = renderStyleOptions(style, clip, segments);
  const { start: clipStart, video: { ytId } } = clip;
  const raw = clip.rawPath ?? (isRenderedPath(clip.filePath) ? null : clip.filePath);
  const local = raw && await stat(raw).then((file) => file.isFile(), () => false) ? raw : null;
  const scratch = await mkdtemp(path.join(tmpdir(), "ai-clipper-opening-"));
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(120_000)]);
  try {
    async function sample(name: string, offset: number, length: number) {
      const outPath = path.join(scratch, name);
      if (local) await extractRenderSegment(local, outPath, offset, length, signal);
      else {
        if (!/^[\w-]{11}$/.test(ytId)) throw new Error("Missing YouTube source");
        await downloadSegment({
          url: `https://www.youtube.com/watch?v=${ytId}`,
          start: clipStart + offset, end: clipStart + offset + length,
          outPath, preview: true, maxAttempts: 1, signal,
        });
      }
      return outPath;
    }
    const rawPath = await sample("start.mp4", 0, Math.min(duration, OPENING_PREVIEW_SECONDS));
    const teaserPath = coldOpen && await sample("teaser.mp4", coldOpen.start, coldOpen.length);
    const trackFaces = style.cropMode === "face" && !style.splitScreen;
    const storedTrack = trackFaces && local && clip.cropTrack ? JSON.parse(clip.cropTrack) : null;
    const cropTrack = !trackFaces ? null : storedTrack?.version === 2 ? storedTrack.track : await detectFaceTrack(rawPath, signal);
    const teaserTrack = teaserPath && trackFaces && storedTrack?.version !== 2
      ? await detectFaceTrack(teaserPath, signal) : undefined;
    const words = clipWords(segments, clip.start, clip.end);
    const outPath = path.join(scratch, "preview.mp4");
    const intro = await renderClip({
      ...options,
      coldOpen: coldOpen && teaserPath ? { ...coldOpen, rawPath: teaserPath, cropTrack: teaserTrack } : undefined,
      rawPath, cropTrack, words, durationSec: duration, outPath,
      previewSeconds: OPENING_PREVIEW_SECONDS, signal,
    });
    await verifyClipMedia(outPath, Math.min(OPENING_PREVIEW_SECONDS, duration + intro), "Export");
    return new Response(new Uint8Array(await readFile(outPath)), {
      headers: { "Content-Type": "video/mp4", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (!signal.aborted) console.warn("[opening preview]", (error as Error).message?.split("\n")[0]);
    return Response.json({ error: "Could not render the opening preview. Try again or check that the source clip is available." }, { status: 502 });
  } finally {
    await rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}


export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const clip = await db.clip.findUnique({
    where: { id }, select: { start: true, end: true, title: true,
      video: { select: { transcripts: { take: 1, select: { segments: true } } } } },
  });
  if (!clip) return Response.json({ error: "Clip not found." }, { status: 404 });
  const segments = JSON.parse(clip.video.transcripts[0]?.segments ?? "[]") as Segment[];
  return Response.json({ suggestion: suggestColdOpen(segments, clip) }, { headers: { "Cache-Control": "private, no-store" } });
}
