import { NextResponse } from "next/server";
import { getAuthUrl, isYoutubeConfigured } from "@/lib/youtube";

export const dynamic = "force-dynamic";

/** Kick off the Google OAuth consent flow. */
export async function GET() {
  if (!isYoutubeConfigured()) {
    return NextResponse.redirect(new URL("/settings?youtube=unconfigured", process.env.APP_URL ?? "http://localhost:3000"));
  }
  return NextResponse.redirect(getAuthUrl());
}
