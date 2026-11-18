import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

export const ACTIVE_CHANNEL_COOKIE = "ai_clipper_channel";
export const DEFAULT_CREATOR_CHANNEL = "default";
export const activeChannelCookieOptions = { path: "/", httpOnly: true, sameSite: "lax" as const, maxAge: 365 * 86400 };

export const getCreatorChannels = cache(async () => {
  const jar = await cookies();
  const channels = await db.creatorChannel.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] });
  const selected = jar.get(ACTIVE_CHANNEL_COOKIE)?.value;
  const active = channels.find(({ id }) => id === selected) ?? channels.find(({ id }) => id === DEFAULT_CREATOR_CHANNEL);
  if (!active) throw new Error("Apply the creator channel database migration before starting AI Clipper.");
  return { channels, active };
});
