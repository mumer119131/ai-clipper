import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ACTIVE_CHANNEL_COOKIE, activeChannelCookieOptions, getCreatorChannels } from "@/lib/creator-channels";

const base = process.env.APP_URL ?? "http://localhost:3000";
type Platform = "youtube" | "tiktok";

function statusRedirect(platform: Platform, status: string) {
  return NextResponse.redirect(new URL(`/settings?${platform}=${status}#publishing-settings`, base));
}

function stateCookie(platform: Platform, state: string) {
  return `ai_clipper_${platform}_${state}`;
}

export async function startPublisherOAuth(
  req: Request, platform: Platform, configured: boolean, authorize: (state: string, verifier: string) => string,
) {
  if (!configured) return statusRedirect(platform, "unconfigured");
  const requested = new URL(req.url).searchParams.get("channel");
  const channel = requested
    ? await db.creatorChannel.findUnique({ where: { id: requested } })
    : (await getCreatorChannels()).active;
  if (!channel) return statusRedirect(platform, "badstate");
  // On a different host the OAuth callback cannot read this origin's cookies.
  // Next.js can reconstruct req.url with the internal listening hostname.
  // The Host header keeps the browser-facing host and port through SSH tunnels.
  const canonical = new URL(`/api/${platform}/auth`, base);
  const incomingHost = req.headers.get("host")?.toLowerCase() ?? new URL(req.url).host;
  if (canonical.host !== incomingHost) {
    canonical.searchParams.set("channel", channel.id);
    if (platform === "youtube" && new URL(req.url).searchParams.get("analytics") === "1") {
      canonical.searchParams.set("analytics", "1");
    }
    return NextResponse.redirect(canonical);
  }
  const state = randomBytes(16).toString("hex");
  const verifier = randomBytes(32).toString("hex");
  const res = NextResponse.redirect(authorize(state, verifier));
  res.cookies.set(stateCookie(platform, state), JSON.stringify({ channelId: channel.id, verifier }), {
    ...activeChannelCookieOptions, maxAge: 600, secure: new URL(base).protocol === "https:",
  });
  return res;
}

export async function finishPublisherOAuth(
  req: Request, platform: Platform, connect: (code: string, channelId: string, verifier: string) => Promise<void>,
) {
  const params = new URL(req.url).searchParams;
  const state = params.get("state");
  if (!state || !/^[a-f0-9]{32}$/.test(state)) return statusRedirect(platform, "badstate");
  const name = stateCookie(platform, state);
  const jar = await cookies();
  const flow = jar.get(name)?.value;
  if (!flow) return statusRedirect(platform, "badstate");
  const code = params.get("code");
  let channelId: string | null = null;
  let status = "denied";
  if (!params.has("error") && code) {
    try {
      const context = JSON.parse(flow) as { channelId: string; verifier: string };
      const channel = await db.creatorChannel.findUnique({ where: { id: context.channelId }, select: { id: true } });
      if (!channel) throw new Error("Creator channel no longer exists.");
      await connect(code, channel.id, context.verifier);
      channelId = channel.id;
      status = "connected";
    } catch (error) {
      status = (error as { code?: string } | null)?.code === "P2002" ? "already-linked" : "failed";
    }
  }
  const res = statusRedirect(platform, status);
  res.cookies.delete(name);
  if (channelId) res.cookies.set(ACTIVE_CHANNEL_COOKIE, channelId, activeChannelCookieOptions);
  return res;
}
