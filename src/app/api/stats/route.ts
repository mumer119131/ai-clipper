import { randomUUID } from "node:crypto";
import { writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { availableParallelism } from "node:os";
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import { getServeUrl } from "@/lib/pipeline/render";
import { autoRenderConcurrency } from "@/lib/generation-settings";
import { deliverySchema, type StatsDelivery } from "@/lib/stats-delivery";
import { renderEliminationSchema, scaleSchema, mapSchema, renderQuizSchema, renderBattleSchema, renderRaceSchema, renderStatsSchema, statsFrames, statsFps } from "@/lib/stats";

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
  const schema = input && typeof input === "object" ? ("trueScale" in input ? scaleSchema : "elimination" in input ? renderEliminationSchema : "map" in input ? mapSchema : "quiz" in input ? renderQuizSchema : "rounds" in input ? renderBattleSchema : "years" in input ? renderRaceSchema : renderStatsSchema) : renderStatsSchema;
  const parsed = schema.safeParse(input);
  if (!parsed.success) return new Response("Check the ranking and pictures.", { status: 400 });
  let delivery: StatsDelivery | undefined;
  if (form?.has("delivery")) {
    if (request.headers.get("x-stats-delivery") !== "1") return new Response("Invalid request.", { status: 403 });
    let plan: unknown;
    try { plan = JSON.parse(String(form.get("delivery"))); } catch { return new Response("Invalid delivery.", { status: 400 }); }
    const result = deliverySchema.safeParse(plan);
    if (!result.success) return new Response("Review the destinations and approve delivery.", { status: 400 });
    delivery = result.data;
    const { getCreatorChannels } = await import("@/lib/creator-channels");
    const { active } = await getCreatorChannels();
    if (active.id !== delivery.channelId) return new Response("Channel changed. Refresh before rendering.", { status: 409 });
    const seconds = statsFrames(parsed.data) / statsFps;
    if (delivery.targets.some(t => (t.platform === "facebook" && seconds > 90) || (t.platform === "youtube" && seconds > 180))) {
      return new Response("Shorten the video for the selected platforms.", { status: 400 });
    }
    const { db } = await import("@/lib/db");
    if (await db.video.findUnique({ where: { id: "stats-" + delivery.requestId }, select: { id: true } })) {
      return new Response("Already saved. Check the Library before retrying.", { status: 409 });
    }
  }
  if (busy) return new Response("Another stats video is rendering. Try again shortly.", { status: 409 });
  const staged: string[] = [];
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
      const file = path.join(serveUrl, "public", track);
      staged.push(file);
      await writeFile(file, new Uint8Array(await audio.arrayBuffer()));
    }
    const speech = [];
    if ("narration" in parsed.data && parsed.data.narration) {
      const { raceNarration } = await import("@/lib/pipeline/race-narration");
      for (const { audio, frame, duration, rate } of await raceNarration(parsed.data, request.signal)) {
        const src = "race-" + randomUUID() + ".wav";
        const file = path.join(serveUrl, "public", src);
        staged.push(file);
        await writeFile(file, audio);
        speech.push({ frame, duration, rate, src });
      }
    }
    const inputProps = { data: parsed.data, track, speech };
    const composition = await selectComposition({ serveUrl, id: "Stats", inputProps });
    request.signal.throwIfAborted();
    const { buffer } = await renderMedia({
      serveUrl, composition, inputProps, cancelSignal, codec: "h264", outputLocation: null,
      x264Preset: "veryfast", concurrency: autoRenderConcurrency(availableParallelism()),
    });
    if (!buffer) throw new Error("Empty render");
    if (delivery) {
      const { saveStatsExport } = await import("./save");
      const saved = await saveStatsExport(parsed.data, delivery, buffer, request.signal);
      let message = "Saved to Library.";
      if (saved.qualityStatus !== "passed") message += " Open the project for quality review before publishing.";
      else if (delivery.mode !== "library" && !request.signal.aborted) {
        try {
          const { publishExportBatch } = await import("../../videos/[id]/publishing-actions");
          const result = await publishExportBatch(saved.videoId, [saved.clipId], delivery.targets, delivery.mode, delivery.consent, delivery.aiGenerated);
          message += " " + [result.message, ...result.failures].join(" ");
        } catch {
          message += " Check the project queue before retrying delivery.";
        }
      }
      const { revalidatePath } = await import("next/cache");
      revalidatePath("/library");
      return Response.json({ ...saved, message });
    }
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
    await Promise.all(staged.map(file => rm(file, { force: true }).catch(() => {})));
  }
}
