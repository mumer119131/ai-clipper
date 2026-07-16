import { db } from "@/lib/db";
import { isRenderedPath } from "@/lib/pipeline/download";
import { getConnectedAccount, publishClip, type TiktokPrivacy } from "@/lib/tiktok";

export const dynamic = "force-dynamic";

type Body = {
  caption?: string;
  privacy?: TiktokPrivacy;
};

/**
 * Direct-post a rendered clip to TikTok, streaming newline-delimited JSON:
 * {type:"progress",value} during upload, {type:"status",value} while TikTok
 * processes, then {type:"done",url} or {type:"error",message}.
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
        if (!account) throw new Error("Connect a TikTok account in Settings first.");

        const clip = await db.clip.findUnique({ where: { id } });
        if (!clip?.filePath || !isRenderedPath(clip.filePath)) {
          throw new Error("Only rendered clips can be posted.");
        }
        if (clip.tiktokPublishId) throw new Error("This clip was already posted to TikTok.");

        const caption = String(body.caption ?? "").trim();
        if (!caption) throw new Error("A caption is required.");

        send({ type: "progress", value: 0 });
        let lastPct = -1;
        const { publishId, url } = await publishClip({
          filePath: clip.filePath,
          caption,
          privacy: body.privacy,
          onProgress: (f) => {
            const pct = Math.floor(f * 100);
            if (pct !== lastPct) {
              lastPct = pct;
              send({ type: "progress", value: f });
            }
          },
          onStatus: (s) => send({ type: "status", value: s }),
        });

        await db.clip.update({
          where: { id },
          data: { tiktokPublishId: publishId, tiktokUrl: url },
        });
        send({ type: "done", url });
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        let message = raw.slice(0, 250);
        if (/token|refresh|expired|scope/i.test(raw)) {
          message = "TikTok session expired or scope missing — reconnect in Settings.";
        }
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
