import { eliminationSchema, scaleSchema, mapSchema, quizSchema, battleSchema, raceSchema } from "@/lib/stats";
import { raceNarration } from "@/lib/pipeline/race-narration";

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site" || !request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response("Unsupported request.", { status: 400 });
  }
  const raw = await request.text();
  if (raw.length > 500000) return new Response("Timeline too large.", { status: 413 });
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return new Response("Invalid JSON.", { status: 400 }); }
  const schema = input && typeof input === "object" ? ("trueScale" in input ? scaleSchema : "elimination" in input ? eliminationSchema : "map" in input ? mapSchema : "quiz" in input ? quizSchema : "rounds" in input ? battleSchema : raceSchema) : raceSchema;
  const data = schema.safeParse(input);
  if (!data.success || !data.data.narration) return new Response("Check your timeline.", { status: 400 });
  try {
    const lines = await raceNarration(data.data, request.signal);
    return Response.json(lines.map(({ audio, ...line }) => ({ ...line, src: "data:audio/wav;base64," + audio.toString("base64") })));
  } catch {
    return new Response("Could not prepare Kokoro narration. Check the model and try a longer timeline.", { status: 500 });
  }
}
