import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isMetaConfigured, metaStartUrl } from "@/lib/meta";

export const dynamic = "force-dynamic";
// Private UI endpoint: do not expose this route through the public OAuth proxy.
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host") || new URL(req.url).host;
  let sameOrigin = false;
  try { sameOrigin = Boolean(origin && new URL(origin).host === host); } catch { /* Invalid Origin is rejected below. */ }
  if (!sameOrigin) return NextResponse.json({ error: "Start from Settings on this server." }, { status: 403 });
  if (!isMetaConfigured()) return NextResponse.json({ error: "Complete the Meta app setup and restart first." }, { status: 409 });
  const form = await req.formData();
  const channelId = form.get("channel");
  if (typeof channelId !== "string" || !await db.creatorChannel.findUnique({ where: { id: channelId } })) return NextResponse.json({ error: "Creator channel not found." }, { status: 404 });
  return NextResponse.redirect(metaStartUrl(channelId), 303);
}
