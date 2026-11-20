import "server-only";
import WebSocket from "ws";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { discordRequest, registerDiscordCommand } from "@/lib/reuploader/discord-api";
import { enqueueReupload, outcome } from "@/lib/reuploader/service";

type Interaction = { id: string; application_id: string; token: string; type: number; guild_id?: string; channel_id?: string; member?: { user: { id: string; bot?: boolean } }; data?: { name: string; options?: { name: string; value: string }[] } };
export async function handleReuploadInteraction(interaction: Interaction, config: { applicationId: string; guildId: string; allowedUsers: string }, token: string) {
  if (interaction.type !== 2 || interaction.data?.name !== "reupload" || interaction.application_id !== config.applicationId) return;
  // Acknowledge before DB work to meet Discord's three-second deadline. Response is private.
  await discordRequest(null, `/interactions/${interaction.id}/${interaction.token}/callback`, "POST", { type: 5, data: { flags: 64 } });
  let content: string;
  try {
    const users: string[] = JSON.parse(config.allowedUsers);
    const user = interaction.member?.user;
    if (interaction.guild_id !== config.guildId || !user || user.bot || !users.includes(user.id)) throw Error("You are not allowed to submit videos to this bot. Ask the studio owner to add your Discord user ID.");
    const previous = await db.reuploadJob.findUnique({ where: { interactionId: interaction.id } });
    if (previous) { content = `Already received. Reupload ${previous.id}: ${previous.status}.`; }
    else {
      const options = interaction.data.options || [];
      const alias = options.find(o => o.name === "channel")?.value;
      const url = options.find(o => o.name === "url")?.value || "";
      const route = await db.reuploadRoute.findFirst({ where: alias ? { alias, enabled: true } : { discordChannelId: interaction.channel_id || "", enabled: true } });
      if (!route) throw Error("No route for this Discord channel. Add a mapping in Settings → Discord or provide channel:route-alias.");
      const { job, duplicate } = await enqueueReupload({ routeId: route.id, url, requestedBy: user.id, interactionId: interaction.id, discordChannelId: interaction.channel_id });
      content = `${duplicate ? "Already in Reuploader" : "Added to Reuploader"}: ${job.routeName} · ${job.delivery === "review" ? "review before publishing" : job.delivery === "schedule" ? "scheduled release" : "publish when ready"}. Job ${job.id}.`;
      if (!duplicate && interaction.channel_id) {
        try {
          const message = await discordRequest<{ id: string }>(token, `/channels/${interaction.channel_id}/messages`, "POST", { content: `Reupload ${job.id} · queued\nRoute: ${job.routeName}`, allowed_mentions: { parse: [] } });
          await db.reuploadJob.update({ where: { id: job.id }, data: { discordMessageId: message.id } });
        } catch { content += " Video saved, but the bot could not send a progress message. Check Send Messages permission."; }
      }
    }
  } catch (error) { content = error instanceof Error ? error.message : "Could not add this video."; }
  await discordRequest(null, `/webhooks/${config.applicationId}/${interaction.token}/messages/@original`, "PATCH", { content, allowed_mentions: { parse: [] } });
}
export async function notifyDiscordJobs(token: string) {
  const jobs = await db.reuploadJob.findMany({ where: { discordChannelId: { not: null }, discordMessageId: { not: null },  }, orderBy: { updatedAt: "desc" }, take: 1000 });
  for (const job of jobs) {
    const state = `${job.status}:${Math.floor(job.progress * 10)}:${job.results}:${job.error}`;
    if (job.notifiedState === state || job.notifiedAt && Date.now() - job.notifiedAt.getTime() < 10_000) continue;
    const posts = Object.entries(outcome(job).posts || {}).map(([platform, post]) => `${platform}: ${post.state}${post.url ? ` · ${post.url}` : ""}${post.error ? ` · ${post.error}` : ""}`);
    const content = [`Reupload ${job.id} · ${job.status}${job.status === "downloading" ? ` ${Math.round(job.progress * 100)}%` : ""}`, job.title || job.routeName, ...posts, job.error || "", job.status === "review" ? "Ready for approval in the Reuploader tab." : ""].filter(Boolean).join("\n").slice(0, 1950);
    try { await discordRequest(token, `/channels/${job.discordChannelId}/messages/${job.discordMessageId}`, "PATCH", { content, allowed_mentions: { parse: [] } }); }
    catch { continue; }
    await db.reuploadJob.update({ where: { id: job.id }, data: { notifiedState: state, notifiedAt: new Date() } });
  }
}
const state = globalThis as typeof globalThis & { __reuploadDiscord?: boolean };
export function startDiscordBot() {
  if (state.__reuploadDiscord) return;
  state.__reuploadDiscord = true;
  let socket: WebSocket | null = null, heartbeat: ReturnType<typeof setInterval> | undefined;
  let readyDeadline: ReturnType<typeof setTimeout> | undefined;
  let revision = "", sequence: number | null = null, session: string | null = null, resumeUrl: string | null = null;
  let nextConnect = 0, acknowledged = true, failures = 0, halted = false;
  const stop = () => { clearInterval(heartbeat); heartbeat = undefined; clearTimeout(readyDeadline); readyDeadline = undefined; const old = socket; socket = null; old?.terminate(); };
  const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
  void (async () => {
    for (;;) {
      try {
        const config = await db.discordSettings.findUnique({ where: { id: "default" } });
        const nextRevision = config ? JSON.stringify([config.token, config.applicationId, config.guildId, config.allowedUsers, config.enabled, config.revision]) : "";
        if (revision !== nextRevision) { stop(); revision = nextRevision; sequence = null; session = null; resumeUrl = null; halted = false; nextConnect = 0; failures = 0; }
        if (!config?.enabled || !config.token) { await sleep(3000); continue; }
        const token = decrypt(config.token);
        if (!socket && !halted && Date.now() >= nextConnect) {
          if (!session) await registerDiscordCommand(token, config.applicationId, config.guildId);
          const gateway = resumeUrl || "wss://gateway.discord.gg";
          // Only resume to Discord's own secure Gateway host.
          if (!/^wss:\/\/(?:[\w-]+\.)*discord\.gg(?:\/|$)/.test(gateway)) throw Error("Discord returned an invalid Gateway host.");
          const ws = new WebSocket(`${gateway.replace(/\/$/, "")}/?v=10&encoding=json`, { handshakeTimeout: 20_000 }); socket = ws;
          let transportError: string | null = null;
          readyDeadline = setTimeout(() => { if (socket !== ws) return; transportError = "Discord did not complete its login handshake. Reconnecting."; ws.terminate(); }, 30_000);
          const send = (body: unknown) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(body)); };
          ws.on("message", raw => { if (socket !== ws) return; void (async () => {
            const message = JSON.parse(raw.toString()); if (message.s != null) sequence = message.s;
            if (message.op === 10) {
              const interval = Number(message.d.heartbeat_interval); if (!Number.isFinite(interval) || interval < 1000) return ws.terminate();
              acknowledged = true;
              clearInterval(heartbeat);
              heartbeat = setInterval(() => { if (!acknowledged) { ws.terminate(); return; } acknowledged = false; send({ op: 1, d: sequence }); }, interval);
              send(session ? { op: 6, d: { token, session_id: session, seq: sequence } } : { op: 2, d: { token, intents: 1, properties: { os: process.platform, browser: "ai-clipper", device: "ai-clipper" } } });
            } else if (message.op === 11) acknowledged = true;
            else if (message.op === 1) send({ op: 1, d: sequence });
            else if (message.op === 7) ws.terminate();
            else if (message.op === 9) { if (!message.d) { session = null; sequence = null; resumeUrl = null; } nextConnect = Date.now() + 5000; ws.terminate(); }
            else if (message.t === "READY" || message.t === "RESUMED") {
              if (message.t === "READY") { session = message.d.session_id; resumeUrl = message.d.resume_gateway_url; }
              failures = 0;
              clearTimeout(readyDeadline); readyDeadline = undefined;
              await db.discordSettings.updateMany({ where: { id: "default", token: config.token, enabled: true }, data: { status: "connected", error: null } });
            } else if (message.t === "INTERACTION_CREATE") {
              try { await handleReuploadInteraction(message.d, config, token); }
              catch { console.warn("[discord] Could not complete a command response; the Gateway remains connected."); }
            }
          })().catch(() => {
            // Never log raw packets/errors: Identify and interaction payloads contain credentials.
            if (socket !== ws) return;
            transportError = "Discord login or Gateway data could not be processed. Reconnecting.";
            ws.terminate();
          }); });
          ws.on("error", () => { transportError ??= "Could not reach Discord's Gateway. Reconnecting."; });
          ws.on("close", code => { if (socket !== ws) return; socket = null; clearInterval(heartbeat); heartbeat = undefined; clearTimeout(readyDeadline); readyDeadline = undefined;
            halted = [4004, 4010, 4011, 4013, 4014].includes(code); failures++;
            if ([4007,4009].includes(code)) { session = null; sequence = null; resumeUrl = null; }
            nextConnect = Math.max(nextConnect, Date.now() + Math.min(60_000, 2000 * 2 ** Math.min(failures, 5)));
            void db.discordSettings.updateMany({ where: { id: "default", token: config.token, enabled: true }, data: { status: halted ? "error" : "reconnecting", error: halted ? "Discord rejected the connection. Check the token, app ID, and bot intents, then save Settings." : transportError } }).catch(() => {});
          });
        }
        if (socket?.readyState === WebSocket.OPEN) await notifyDiscordJobs(token);
      } catch (error) {
        nextConnect = Date.now() + 30_000;
        await db.discordSettings.updateMany({ where: { id: "default", enabled: true }, data: { status: "error", error: error instanceof Error && error.message.startsWith("Discord") ? error.message : "Could not connect to Discord. Check the bot settings and network." } }).catch(() => {});
      }
      await sleep(3000);
    }
  })();
}
