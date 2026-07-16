import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { REDIRECT_URI, codeChallenge, getAuthUrl, isTiktokConfigured } from "@/lib/tiktok";

export const dynamic = "force-dynamic";

const base = process.env.APP_URL ?? "http://localhost:3000";
const cookieOpts = { httpOnly: true, sameSite: "lax" as const, maxAge: 600, path: "/" };

/** Kick off the TikTok OAuth consent flow (CSRF state + PKCE verifier in cookies). */
export async function GET() {
  if (!isTiktokConfigured()) {
    return NextResponse.redirect(new URL("/settings?tiktok=unconfigured", base));
  }
  // Masked diagnostic: confirm which key the running server loaded (sandbox
  // keys are usually prefixed "sbaw…"). Never logs the full key.
  const key = process.env.TIKTOK_CLIENT_KEY?.trim() ?? "";
  console.log(
    `[tiktok] auth start · client_key=${key.slice(0, 6)}…(${key.length} chars) · ` +
      `redirect_uri=${REDIRECT_URI}`,
  );

  const state = randomBytes(16).toString("hex");
  const verifier = randomBytes(32).toString("hex"); // 64 chars — a valid PKCE verifier
  const res = NextResponse.redirect(getAuthUrl(state, codeChallenge(verifier)));
  res.cookies.set("tiktok_oauth_state", state, cookieOpts);
  res.cookies.set("tiktok_code_verifier", verifier, cookieOpts);
  return res;
}
