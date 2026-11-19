import { NextResponse } from "next/server";
import { validMetaStart } from "@/lib/meta";
import { ACTIVE_CHANNEL_COOKIE, activeChannelCookieOptions } from "@/lib/creator-channels";

export const dynamic = "force-dynamic";
// Private return route: restore the workspace that initiated the public login.
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!validMetaStart(url)) return NextResponse.json({ error: "Connection return expired. Open Settings and reconnect." }, { status: 403 });
  const response = NextResponse.redirect(new URL("/settings?meta=connected#publishing-settings", process.env.APP_URL || "http://localhost:3000"));
  response.cookies.set(ACTIVE_CHANNEL_COOKIE, url.searchParams.get("channel")!, activeChannelCookieOptions);
  return response;
}
