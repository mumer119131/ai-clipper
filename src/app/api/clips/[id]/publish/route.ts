import { db } from "@/lib/db";
import { isRenderedPath } from "@/lib/pipeline/download";
import { getConnectedAccount, uploadClip } from "@/lib/youtube";

export const dynamic = "force-dynamic";

type Body = {
  title?: string;
  description?: string;
  tags?: string[];
  privacy?: "private" | "unlisted" | "public";
  publishAtIso?: string;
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
      try {
        const account = await getConnectedAccount();
        if (!account) throw new Error("Connect a YouTube channel in Settings first.");

        const clip = await db.clip.findUnique({ where: { id } });
        if (!clip?.filePath || !isRenderedPath(clip.filePath)) {
          throw new Error("Only rendered clips can be published.");
        }
        if (clip.youtubeId) throw new Error("This clip is already published or scheduled.");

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
        }

        send({ type: "progress", value: 0 });
        let lastPct = -1;
        const { videoId, url } = await uploadClip({
          filePath: clip.filePath,
          title,
          description: String(body.description ?? ""),
          tags: Array.isArray(body.tags) ? body.tags : [],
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
          data: { youtubeId: videoId, youtubeUrl: url, scheduledAt },
        });
        send({ type: "done", url, scheduled: Boolean(publishAt) });
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        let message = raw.slice(0, 250);
        if (/quota/i.test(raw)) message = "YouTube upload quota exceeded for today (~6 uploads/day).";
        else if (/invalid_grant|token/i.test(raw)) message = "YouTube session expired — reconnect in Settings.";
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" },
  });
}
