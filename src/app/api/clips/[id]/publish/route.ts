import { db } from "@/lib/db";
import { isRenderedPath } from "@/lib/pipeline/download";
import { deletingProjects, manualYoutubeUploads, schedulingYoutubeClips } from "@/lib/pipeline/project-activity";
import { getConnectedAccount, uploadClip } from "@/lib/youtube";
import { youtubeErrorReasons, youtubeQuotaFailure, type YoutubeErrorResponse } from "@/lib/youtube-quota";
import { youtubeClipDestination } from "@/lib/pipeline/youtube-schedule";
import { requireQualityApproval } from "@/lib/quality-review";

export const dynamic = "force-dynamic";

type Body = {
  title?: string;
  description?: string;
  tags?: string[];
  privacy?: "private" | "unlisted" | "public";
  publishAtIso?: string;
  destinationChannelId?: string;
};

/**
 * Upload a rendered clip to YouTube, streaming progress as newline-delimited
 * JSON: {type:"progress",value} … then {type:"done",url} or {type:"error"}.
 * Handles both immediate publish and scheduled (publishAt) uploads.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json()) as Body;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      if (manualYoutubeUploads.has(id)) {
        send({ type: "error", message: "This clip is already uploading." });
        controller.close();
        return;
      }
      if (schedulingYoutubeClips.has(id)) {
        send({ type: "error", message: "This clip is being added to the YouTube queue." });
        controller.close();
        return;
      }
      manualYoutubeUploads.add(id);
      try {
        const clip = await db.clip.findUnique({ where: { id }, include: { youtubeUpload: true, video: { select: { creatorChannelId: true, sourceType: true } } } });
        if (!clip?.filePath || !isRenderedPath(clip.filePath)) {
          throw new Error("Only rendered clips can be published.");
        }
        if (deletingProjects.has(clip.videoId)) throw new Error("This project is being deleted.");
        if (clip.youtubeId) throw new Error("This clip is already published or scheduled.");
        if (clip.youtubeUpload) {
          throw new Error("This clip is already in the YouTube queue.");
        }
        await requireQualityApproval(id);
        const creatorChannelId = clip.video.creatorChannelId;
        const account = await getConnectedAccount(creatorChannelId);
        if (!account?.channelId || account.channelId !== body.destinationChannelId) {
          throw new Error("The YouTube connection changed. Refresh this project before publishing.");
        }

        const title = String(body.title ?? "").trim();
        if (!title) throw new Error("A title is required.");

        let publishAt: string | undefined;
        let scheduledAt: Date | null = null;
        if (body.publishAtIso) {
          const d = new Date(body.publishAtIso);
          if (isNaN(d.getTime())) throw new Error("Invalid schedule time.");
          if (d.getTime() < Date.now() + 10 * 60_000) {
            throw new Error("Pick a time at least 10 minutes from now.");
          }
          publishAt = d.toISOString();
          scheduledAt = d;
          const gte = new Date(Math.floor(d.getTime() / 60_000) * 60_000);
          const lt = new Date(gte.getTime() + 60_000);
          const [queued, published] = await Promise.all([
            db.youtubeUpload.findFirst({ where: { channelId: account.channelId, slot: { gte, lt } }, select: { clipId: true } }),
            db.clip.findFirst({ where: { ...youtubeClipDestination(creatorChannelId, account.channelId), scheduledAt: { gte, lt } }, select: { id: true } }),
          ]);
          if (queued || published) throw new Error("This YouTube channel already has a clip reserved for that time.");
        }

        send({ type: "progress", value: 0 });
        let lastPct = -1;
        const { videoId, url } = await uploadClip({
          creatorChannelId,
          channelId: account.channelId,
          filePath: clip.filePath,
          title,
          description: String(body.description ?? ""),
          tags: clip.video.sourceType === "stats" ? JSON.parse(clip.hashtags) : Array.isArray(body.tags) ? body.tags : [],
          privacy: body.privacy ?? "private",
          publishAt,
          onProgress: (f) => {
            const pct = Math.floor(f * 100);
            if (pct !== lastPct) {
              lastPct = pct;
              send({ type: "progress", value: f });
            }
          },
        });

        await db.clip.update({
          where: { id },
          data: { youtubeId: videoId, youtubeChannelId: account.channelId, youtubeUrl: url, scheduledAt,
            publishedSnapshot: clip.renderSnapshot },
        });
        send({ type: "done", url, scheduled: Boolean(publishAt) });
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        let message = raw.slice(0, 250);
        const response = (err as { response?: { data?: YoutubeErrorResponse } } | null)?.response;
        const quota = youtubeQuotaFailure(youtubeErrorReasons(response?.data));
        if (quota) message = quota.message;
        else if (/quota/i.test(raw)) message = "YouTube upload quota exceeded. Try again after the quota resets.";
        else if (/invalid_grant|token/i.test(raw)) message = "YouTube session expired — reconnect in Settings.";
        send({ type: "error", message });
      } finally {
        manualYoutubeUploads.delete(id);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" },
  });
}
