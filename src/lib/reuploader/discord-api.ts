import "server-only";
const API = "https://discord.com/api/v10";
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
export async function discordRequest<T = Record<string, unknown>>(token: string | null, endpoint: string, method = "GET", body?: unknown): Promise<T> {
  if (!endpoint.startsWith("/") || endpoint.startsWith("//")) throw Error("Invalid Discord endpoint.");
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(API + endpoint, { method, redirect: "error", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bot ${token}` } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10_000) });
    if (response.status === 429) {
      const data = await response.json(); const seconds = Number(data.retry_after);
      if (attempt < 2 && Number.isFinite(seconds) && seconds >= 0 && seconds <= 10) { await pause(Math.ceil(seconds * 1000) + 50); continue; }
      throw Error("Discord rate limited this operation. Try again shortly.");
    }
    if (!response.ok) throw Error(response.status === 401 ? "Discord rejected the bot token." : response.status === 403 ? "Discord denied access. Check the bot's server/channel permissions." : `Discord returned HTTP ${response.status}.`);
    return response.status === 204 ? undefined as T : await response.json() as T;
  }
  throw Error("Discord request failed.");
}
export async function verifyDiscord(token: string, applicationId: string, guildId: string) {
  const application = await discordRequest<{ id: string }>(token, "/oauth2/applications/@me");
  if (application.id !== applicationId) throw Error("Application ID does not match this bot token.");
  await discordRequest(token, `/guilds/${guildId}`);
  return application;
}
export async function registerDiscordCommand(token: string, applicationId: string, guildId: string) {
  // POST upserts this command by name. Never overwrite another application's commands.
  await discordRequest(token, `/applications/${applicationId}/guilds/${guildId}/commands`, "POST", { name: "reupload", description: "Send a video to AI Clipper Reuploader", type: 1, options: [
    { name: "url", description: "Public YouTube, X, or Instagram video URL", type: 3, required: true, max_length: 2048 },
    { name: "channel", description: "Optional route alias, e.g. gta6 (otherwise use this Discord channel's mapping)", type: 3, max_length: 40 },
  ] });
}
export const DISCORD_ID = /^\d{16,22}$/;
export function discordInvite(applicationId: string) {
  return `https://discord.com/oauth2/authorize?client_id=${applicationId}&scope=bot%20applications.commands&permissions=84992`;
}
