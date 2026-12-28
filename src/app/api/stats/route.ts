import { randomUUID } from "node:crypto";
import { writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { availableParallelism } from "node:os";
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import { getServeUrl } from "@/lib/pipeline/render";
import { autoRenderConcurrency } from "@/lib/generation-settings";
import { renderStatsSchema } from "@/lib/stats";

let busy = false;

export async function POST(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  const multipart = type.startsWith("multipart/form-data;");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (!multipart && !type.startsWith("application/json"))) {
    return new Response("Unsupported request.", { status: 400 });
  }
  if (Number(request.headers.get("content-length")) > (multipart ? 28_200_000 : 3_100_000)) {
    return new Response("Audio or ranking too large.", { status: 413 });
  }
  const form = multipart ? await request.formData().catch(() => null) : null;
  const audio = form?.get("audio");
  const raw = form ? form.get("data") : await request.text().catch(() => "");
  if (typeof raw !== "string" || raw.length > 3_100_000) return new Response("Invalid ranking.", { status: 400 });
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return new Response("Invalid JSON.", { status: 400 }); }
  const parsed = renderStatsSchema.safeParse(input);
  if (!parsed.success) return new Response("Check the ranking and pictures.", { status: 400 });
  if (busy) return new Response("Another stats video is rendering. Try again shortly.", { status: 409 });
  let staged: string | undefined;
  busy = true;
  const { cancel, cancelSignal } = makeCancelSignal();
  request.signal.addEventListener("abort", cancel, { once: true });
  try {
    const serveUrl = await getServeUrl();
    let track = parsed.data.background === "pulse" ? "stats/pulse.mp3" : "";
    if (parsed.data.background === "custom") {
      if (!(audio instanceof File) || audio.size > 25_000_000 || !/\.(mp3|wav|m4a)$/i.test(audio.name)) {
        return new Response("Select an MP3, WAV or M4A under 25 MB.", { status: 400 });
      }
      track = "stats-" + randomUUID() + path.extname(audio.name).toLowerCase();
      staged = path.join(serveUrl, "public", track);
      await writeFile(staged, new Uint8Array(await audio.arrayBuffer()));
    }
    const inputProps = { data: parsed.data, track };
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
    if (staged) await rm(staged, { force: true }).catch(() => {});
  }
}
