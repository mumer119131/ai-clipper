import { NextResponse } from "next/server";
import { connectFromCode } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const base = process.env.APP_URL ?? "http://localhost:3000";

/** OAuth redirect target — exchanges the code and stores the connection. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");

  if (error || !code) {
    return NextResponse.redirect(new URL(`/settings?youtube=denied`, base));
  }

  try {
    await connectFromCode(code);
    return NextResponse.redirect(new URL(`/settings?youtube=connected`, base));
  } catch {
    return NextResponse.redirect(new URL(`/settings?youtube=failed`, base));
  }
}
