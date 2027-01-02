"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ACTIVE_CHANNEL_COOKIE, activeChannelCookieOptions } from "@/lib/creator-channels";
import { compactContext, MAX_CONTENT_CONTEXT } from "@/lib/pipeline/editorial-context";

async function selectChannel(id: string) {
  (await cookies()).set(ACTIVE_CHANNEL_COOKIE, id, activeChannelCookieOptions);
}

export async function switchCreatorChannel(id: string, pathname: string) {
  const channel = await db.creatorChannel.findUnique({ where: { id }, select: { id: true } });
  if (!channel) return;
  await selectChannel(channel.id);
  redirect(["/", "/library", "/settings", "/presets", "/reuploader", "/stats", "/stats-over-time", "/battles", "/higher-lower", "/true-scale", "/elimination", "/conflict-map"].includes(pathname) ? pathname : "/library");
}

function profileUrl(input: string, domain: string) {
  if (!input.trim()) return null;
  const url = new URL(input.trim());
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
    ![domain, `www.${domain}`].includes(url.hostname) || url.pathname === "/") throw new Error("Invalid profile URL");
  return url.href;
}

export async function saveCreatorChannel(id: string | null, data: {
  name: string; instagramUrl: string; facebookUrl: string; contentContext?: string; streamerName?: string;
}) {
  const name = data.name.trim();
  if (!name || name.length > 60) return { ok: false, message: "Enter a channel name from 1 to 60 characters." } as const;
  let instagramUrl: string | null;
  let facebookUrl: string | null;
  try {
    instagramUrl = profileUrl(data.instagramUrl, "instagram.com");
    facebookUrl = profileUrl(data.facebookUrl, "facebook.com");
  } catch {
    return { ok: false, message: "Enter full Instagram and Facebook profile links starting with https://." } as const;
  }
  const fields = { name, streamerName: compactContext(data.streamerName, 100) || null, instagramUrl, facebookUrl, contentContext: compactContext(data.contentContext, MAX_CONTENT_CONTEXT) || null };
  if (id) {
    const { count } = await db.creatorChannel.updateMany({ where: { id }, data: fields });
    if (!count) return { ok: false, message: "Channel no longer exists." } as const;
  } else {
    const channel = await db.creatorChannel.create({ data: fields });
    await selectChannel(channel.id);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Channel saved." : "Channel created." } as const;
}
