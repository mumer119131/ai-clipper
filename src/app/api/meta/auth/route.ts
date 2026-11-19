import { NextResponse } from "next/server";
import { isMetaConfigured, metaAuthUrl, validMetaStart } from "@/lib/meta";
import { startPublisherOAuth } from "@/lib/publisher-oauth";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (!validMetaStart(new URL(req.url))) return NextResponse.json({ error: "Start the Meta connection from AI Clipper Settings." }, { status: 403 });
  return startPublisherOAuth(req, "meta", isMetaConfigured(), metaAuthUrl);
}
