import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { Segment, Word } from "@/lib/pipeline/types";

export const dynamic = "force-dynamic";

const WINDOW_PAD = 45; // seconds of surrounding context on each side

/** Words around a clip (absolute timestamps) — powers the trim editor. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const clip = await db.clip.findUnique({ where: { id }, include: { video: true } });
  if (!clip) return NextResponse.json({ error: "not found" }, { status: 404 });

  const transcript = await db.transcript.findFirst({ where: { videoId: clip.videoId } });
  if (!transcript) return NextResponse.json({ error: "no transcript" }, { status: 404 });

  const segments: Segment[] = JSON.parse(transcript.segments);
  const windowStart = Math.max(0, clip.start - WINDOW_PAD);
  const windowEnd = Math.min(clip.video.duration, clip.end + WINDOW_PAD);

  const words: Word[] = [];
  for (const seg of segments) {
    if (seg.end < windowStart || seg.start > windowEnd) continue;
    for (const w of seg.words) {
      if (w.start >= windowStart && w.start <= windowEnd) words.push(w);
    }
  }

  return NextResponse.json({
    clipStart: clip.start,
    clipEnd: clip.end,
    windowStart,
    windowEnd,
    videoDuration: clip.video.duration,
    words,
  });
}
