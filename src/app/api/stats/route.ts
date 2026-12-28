import { availableParallelism } from "node:os";
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import { getServeUrl } from "@/lib/pipeline/render";
import { autoRenderConcurrency } from "@/lib/generation-settings";
import { renderStatsSchema } from "@/lib/stats";

let busy = false;

export async function POST(request: Request) {
  if (request.headers.get("content-type") !== "application/json" ||
      Number(request.headers.get("content-length")) > 3_100_000) {
    return new Response("Expected a JSON ranking under 3 MB.", { status: 400 });
  }
  const parsed = renderStatsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response("Check the ranking and pictures.", { status: 400 });
  if (busy) return new Response("Another stats video is rendering. Try again shortly.", { status: 409 });
  busy = true;
  const { cancel, cancelSignal } = makeCancelSignal();
  request.signal.addEventListener("abort", cancel, { once: true });
  try {
    const serveUrl = await getServeUrl();
    const inputProps = { data: parsed.data };
    const composition = await selectComposition({ serveUrl, id: "Stats", inputProps });
    request.signal.throwIfAborted();
    const { buffer } = await renderMedia({
      serveUrl, composition, inputProps, cancelSignal, codec: "h264", outputLocation: null,
      x264Preset: "veryfast", concurrency: autoRenderConcurrency(availableParallelism()),
    });
    if (!buffer) throw new Error("Empty render");
    return new Response(new Uint8Array(buffer), { headers: {
      "Content-Type": "video/mp4", "Content-Disposition": 'attachment; filename="stats-short.mp4"',
      "Cache-Control": "no-store",
    } });
  } catch (error) {
    console.error("Stats render failed", error instanceof Error ? error.message.slice(0, 300) : "Unknown error");
    return new Response("Render failed. Check the server log and retry.", { status: 500 });
  } finally {
    request.signal.removeEventListener("abort", cancel);
    busy = false;
  }
}
