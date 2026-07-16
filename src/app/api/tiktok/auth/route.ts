import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { getAuthUrl, isTiktokConfigured } from "@/lib/tiktok";

export const dynamic = "force-dynamic";

const base = process.env.APP_URL ?? "http://localhost:3000";

/** Kick off the TikTok OAuth consent flow (with a CSRF state cookie). */
export async function GET() {
  if (!isTiktokConfigured()) {
    return NextResponse.redirect(new URL("/settings?tiktok=unconfigured", base));
  }
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(getAuthUrl(state));
  res.cookies.set("tiktok_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });
  return res;
}
