"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { encrypt, decrypt } from "@/lib/crypto";
import { DISCORD_ID, verifyDiscord } from "@/lib/reuploader/discord-api";
import { channelDestinations } from "@/lib/reuploader/service";
const settingsSchema = z.object({ token: z.string().max(300).default(""), applicationId: z.string().regex(DISCORD_ID), guildId: z.string().regex(DISCORD_ID), allowedUsers: z.string().max(1500), enabled: z.boolean() });
export async function saveDiscordSettings(input: unknown) {
  try {
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) throw Error("Enter valid Discord application and server IDs.");
    const { token: supplied, allowedUsers, ...fields } = parsed.data;
    const users = [...new Set(allowedUsers.split(/[\s,]+/).filter(Boolean))];
    if (!users.length || users.length > 30 || users.some(id => !DISCORD_ID.test(id))) throw Error("Add 1–30 allowed Discord user IDs, separated by commas.");
    const current = await db.discordSettings.findUnique({ where: { id: "default" } });
    const token = supplied.trim() ? encrypt(supplied.trim()) : current?.token ?? null;
    if (fields.enabled) { if (!token) throw Error("Enter your bot token first."); await verifyDiscord(decrypt(token), fields.applicationId, fields.guildId); }
    await db.discordSettings.upsert({ where: { id: "default" }, create: { ...fields, revision: 1, token, allowedUsers: JSON.stringify(users), status: fields.enabled ? "connecting" : "disabled" }, update: { ...fields, revision: { increment: 1 }, token, allowedUsers: JSON.stringify(users), status: fields.enabled ? "connecting" : "disabled", error: null } });
    revalidatePath("/settings"); return { ok: true, message: fields.enabled ? "Bot enabled. /reupload will appear in your server shortly." : "Discord settings saved. Bot is disabled." };
  } catch (error) { return { ok: false, message: error instanceof Error ? error.message : "Could not save Discord settings." }; }
}
export async function setDiscordEnabled(enabled: boolean) {
  if (enabled !== false) return { ok: false, message: "Use Save and connect to enable the bot." };
  await db.discordSettings.updateMany({ where: { id: "default" }, data: { enabled: false, status: "disabled", error: null } });
  revalidatePath("/settings"); return { ok: true, message: "Bot disabled. Already submitted jobs keep their delivery settings." };
}
const routeSchema = z.object({ id: z.string().optional(), name: z.string().trim().min(1).max(60), alias: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,39}$/), discordChannelId: z.string().regex(DISCORD_ID), creatorChannelId: z.string().min(1).max(100), platforms: z.array(z.enum(["youtube", "facebook", "instagram"])).min(1).max(3), delivery: z.enum(["now", "schedule", "review"]), enabled: z.boolean(), consent: z.boolean() });
export async function saveReuploadRoute(input: unknown) {
  try {
    const parsed = routeSchema.safeParse(input); if (!parsed.success) throw Error("Check the route name, alias, Discord channel ID, and destinations.");
    const { id, platforms, consent, ...data } = parsed.data;
    if (!consent && data.delivery !== "review") throw Error("Approve automatic publishing for this route, or choose Review first.");
    if (!await db.creatorChannel.findUnique({ where: { id: data.creatorChannelId } })) throw Error("Creator channel no longer exists.");
    const connected = await channelDestinations(data.creatorChannelId);
    if (platforms.some(platform => !connected.some(d => d.platform === platform))) throw Error("Connect every chosen publishing account in this creator channel first.");
    if (new Set(platforms).size !== platforms.length) throw Error("Choose each platform once.");
    const fields = { ...data, platforms: JSON.stringify(platforms) };
    if (id) await db.reuploadRoute.update({ where: { id }, data: fields });
    else { if (await db.reuploadRoute.count() >= 50) throw Error("You can configure up to 50 routes."); await db.reuploadRoute.create({ data: fields }); }
    revalidatePath("/settings"); revalidatePath("/reuploader"); return { ok: true, message: "Route saved." };
  } catch (error) { return { ok: false, message: error && typeof error === "object" && "code" in error && error.code === "P2002" ? "That route alias or Discord channel is already mapped." : error instanceof Error ? error.message : "Could not save route." }; }
}
export async function removeReuploadRoute(id: string) {
  await db.reuploadRoute.deleteMany({ where: { id } });
  revalidatePath("/settings"); revalidatePath("/reuploader"); return { ok: true, message: "Route removed. Existing jobs keep their saved destinations." };
}
