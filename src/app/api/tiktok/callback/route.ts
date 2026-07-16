import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectFromCode } from "@/lib/tiktok";

export const dynamic = "force-dynamic";

const base = process.env.APP_URL ?? "http://localhost:3000";

/** OAuth redirect target — verifies state, exchanges the code, stores the connection. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  const state = url.searchParams.get("state");

  const jar = await cookies();
  const expected = jar.get("tiktok_oauth_state")?.value;
  const verifier = jar.get("tiktok_code_verifier")?.value;

  if (error || !code) {
    return NextResponse.redirect(new URL("/settings?tiktok=denied", base));
  }
  if (!state || !expected || state !== expected || !verifier) {
    return NextResponse.redirect(new URL("/settings?tiktok=badstate", base));
  }

  try {
    await connectFromCode(code, verifier);
    const res = NextResponse.redirect(new URL("/settings?tiktok=connected", base));
    res.cookies.delete("tiktok_oauth_state");
    res.cookies.delete("tiktok_code_verifier");
    return res;
  } catch {
    return NextResponse.redirect(new URL("/settings?tiktok=failed", base));
  }
}
