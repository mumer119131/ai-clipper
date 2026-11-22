import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";

export type MetaPlatform = "facebook" | "instagram";
type Page = { id: string; name: string; access_token: string; tasks?: string[]; instagram_business_account?: { id: string; username?: string } };
export const metaVersion = () => process.env.META_GRAPH_VERSION || "v27.0";
export const metaBase = () => process.env.META_APP_URL || process.env.APP_URL || "http://localhost:3000";
const callback = () => new URL("/api/meta/callback", metaBase()).toString();

// The public OAuth proxy must not let visitors attach their own Page to a
// private workspace. Only the private /connect route can issue a start ticket.
export function metaStartUrl(channelId: string) {
  const expires = String(Date.now() + 600_000);
  const nonce = randomBytes(16).toString("hex");
  const signature = createHmac("sha256", process.env.APP_SECRET!).update(`${channelId}:${expires}:${nonce}`).digest("hex");
  const url = new URL("/api/meta/auth", metaBase());
  url.search = new URLSearchParams({ channel: channelId, expires, nonce, signature }).toString();
  return url.toString();
}

export function validMetaStart(url: URL) {
  const p = url.searchParams;
  const channel = p.get("channel") ?? "";
  const expires = p.get("expires") ?? "";
  const nonce = p.get("nonce") ?? "";
  const signature = p.get("signature") ?? "";
  if (!process.env.APP_SECRET || !channel || !/^\d+$/.test(expires) || !/^[a-f0-9]{32}$/.test(nonce) ||
    !/^[a-f0-9]{64}$/.test(signature) || Number(expires) < Date.now() || Number(expires) > Date.now() + 600_000) return false;
  const expected = createHmac("sha256", process.env.APP_SECRET).update(`${channel}:${expires}:${nonce}`).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export function isMetaConfigured() {
  try {
    return Boolean(process.env.APP_SECRET && process.env.META_APP_ID && process.env.META_APP_SECRET && process.env.META_LOGIN_CONFIG_ID &&
      new URL(metaBase()).protocol === "https:" && /^v\d+\.\d+$/.test(metaVersion()));
  } catch { return false; }
}

export function metaAuthUrl(state: string) {
  const url = new URL(`https://www.facebook.com/${metaVersion()}/dialog/oauth`);
  url.search = new URLSearchParams({ client_id: process.env.META_APP_ID!, redirect_uri: callback(),
    config_id: process.env.META_LOGIN_CONFIG_ID!, response_type: "code", state }).toString();
  return url.toString();
}

// Keep tokens out of URLs, logs, client props, and API error messages.
export class MetaApiError extends Error {
  constructor(public code: number, public subcode: number, public retryable: boolean) {
    super(code === 368 ? `Meta temporarily blocked publishing (code 368${subcode ? `/${subcode}` : ""}). Check Facebook account/Page status and wait for the block to lift before retrying.` :
      code === 190 ? "Meta connection expired. Reconnect in Settings." :
      [10, 200, 299].includes(code) ? "Meta publishing permission is missing. Review app permissions and reconnect in Settings." :
      [4, 17, 32, 613, 80001].includes(code) ? "Meta’s publishing limit was reached. Try again later." :
      `Meta rejected the request (code ${code}${subcode ? `/${subcode}` : ""}). Check the app permissions and Reel requirements.`);
  }
}

export function isMetaPublishingBlocked(error: string | null | undefined) {
  return /\bcode 368(?:[\/) .]|$)/.test(error || "");
}

export function describeMetaPublishingError(error: string | null) {
  if (!isMetaPublishingBlocked(error)) return error;
  const subcode = Number(/code 368\/(\d+)/.exec(error || "")?.[1]) || 0;
  return new MetaApiError(368, subcode, false).message;
}

export async function metaRequest<T>(path: string, token: string, fields: Record<string, string> = {}, method: "GET" | "POST" = "GET"): Promise<T> {
  const url = new URL(`https://graph.facebook.com/${metaVersion()}/${path}`);
  if (method === "GET") url.search = new URLSearchParams(fields).toString();
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${token}` },
    ...(method === "POST" ? { body: new URLSearchParams(fields) } : {}),
    cache: "no-store", signal: AbortSignal.timeout(60_000), redirect: "error" });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.error) {
    throw new MetaApiError(Number(body?.error?.code) || response.status, Number(body?.error?.error_subcode) || 0, Boolean(body?.error?.is_transient));
  }
  if (!body) throw new Error("Meta returned an unreadable response. Check the post status before retrying.");
  return body as T;
}

export async function connectMetaFromCode(code: string, channelId: string) {
  const short = await metaRequest<{ access_token: string }>("oauth/access_token", "", {
    client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET!, redirect_uri: callback(), code,
  }, "POST");
  const long = await metaRequest<{ access_token: string }>("oauth/access_token", "", {
    grant_type: "fb_exchange_token", client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET!, fb_exchange_token: short.access_token,
  }, "POST");
  if (!long.access_token) throw new Error("Meta did not grant a user access token.");
  const pages: Page[] = [];
  let after = "";
  // Construct each cursor request ourselves: never follow a URL containing a token.
  for (let count = 0; count < 50; count++) {
    const result = await metaRequest<{ data: Page[]; paging?: { next?: string; cursors?: { after?: string } } }>("me/accounts", long.access_token, {
      fields: "id,name,access_token,tasks,instagram_business_account{id,username}", limit: "100", ...(after ? { after } : {}),
    });
    pages.push(...result.data.filter((p) => /^\d+$/.test(p.id) && p.access_token && p.tasks?.some((t) => ["CREATE_CONTENT", "MANAGE", "PROFILE_PLUS_CREATE_CONTENT"].includes(t))));
    if (!result.paging?.next) break;
    const cursor = result.paging.cursors?.after;
    if (!cursor || cursor === after) throw new Error("Meta’s Page list could not be completed. Reconnect and choose fewer assets.");
    after = cursor;
    if (count === 49) throw new Error("Too many Pages. Reconnect and grant access only to the Pages you use.");
  }
  if (!pages.length) throw new Error("No eligible Facebook Pages were granted.");
  await db.metaConnectionGrant.upsert({ where: { id: channelId },
    create: { id: channelId, pages: encrypt(JSON.stringify(pages)), expiresAt: new Date(Date.now() + 600_000) },
    update: { pages: encrypt(JSON.stringify(pages)), expiresAt: new Date(Date.now() + 600_000) } });
}

export async function metaConnection(channelId: string) {
  const [account, grant] = await Promise.all([
    db.metaAccount.findUnique({ where: { id: channelId }, select: { pageId: true, pageName: true, instagramId: true, instagramUsername: true } }),
    db.metaConnectionGrant.findUnique({ where: { id: channelId } }),
  ]);
  const pages = grant && grant.expiresAt.getTime() > Date.now() ? JSON.parse(decrypt(grant.pages)) as Page[] : [];
  return { account, pages: pages.map((p) => ({ id: p.id, name: p.name, instagramUsername: p.instagram_business_account?.username ?? null })) };
}

export async function selectMetaPage(channelId: string, pageId: string) {
  await db.$transaction(async (tx) => {
    const grant = await tx.metaConnectionGrant.findUnique({ where: { id: channelId } });
    if (!grant || grant.expiresAt.getTime() <= Date.now()) throw new Error("Page selection expired. Connect Meta again.");
    const page = (JSON.parse(decrypt(grant.pages)) as Page[]).find((p) => p.id === pageId);
    if (!page) throw new Error("Choose a Page from this connection.");
    const [current, pending] = await Promise.all([
      tx.metaAccount.findUnique({ where: { id: channelId } }),
      tx.metaReelPost.findMany({ where: { clip: { video: { creatorChannelId: channelId } }, status: { in: META_ACTIVE } },
        select: { platform: true, destinationId: true, status: true, remoteId: true, publishAttempted: true } }),
    ]);
    if (pending.some(post => post.status !== "queued" || post.remoteId || post.publishAttempted)) {
      throw new Error("Wait for active Meta uploads or publication checks to finish before reconnecting.");
    }
    const instagramId = page.instagram_business_account?.id ?? null;
    const sameAccounts = current?.pageId === page.id && current.instagramId === instagramId;
    if (pending.length && (!sameAccounts || pending.some(post => post.destinationId !== (post.platform === "facebook" ? page.id : instagramId)))) {
      throw new Error("Cancel queued Meta posts before choosing a different Facebook Page or Instagram account. Reconnecting the same accounts keeps their schedules.");
    }
    const data = { pageId: page.id, pageName: page.name, accessToken: encrypt(page.access_token),
      instagramId: page.instagram_business_account?.id ?? null, instagramUsername: page.instagram_business_account?.username ?? null, connectedAt: new Date() };
    await tx.metaAccount.upsert({ where: { id: channelId }, create: { id: channelId, ...data }, update: data });
    await tx.metaConnectionGrant.delete({ where: { id: channelId } });
  });
}

export const META_ACTIVE = ["queued", "initializing", "uploading", "processing", "publishing"];

export function validateMetaUploadUrl(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.hostname !== "rupload.facebook.com" || url.port || url.username || url.password ||
    !/^\/(video-upload|ig-api-upload)\//.test(url.pathname)) throw new Error("Meta returned an unexpected upload address.");
  return url.toString();
}

export async function uploadMetaFile(url: string, file: string, token: string, offset = 0) {
  const { size } = await stat(file);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > size) throw new Error("Meta returned an invalid upload offset.");
  if (offset === size) return;
  const stream = createReadStream(file, { start: offset });
  try {
    const response = await fetch(validateMetaUploadUrl(url), {
      method: "POST", headers: { Authorization: `OAuth ${token}`, offset: String(offset), file_size: String(size),
        "Content-Type": "application/octet-stream", "Content-Length": String(size - offset) },
      body: Readable.toWeb(stream) as ReadableStream, duplex: "half", redirect: "error", signal: AbortSignal.timeout(30 * 60_000),
    } as RequestInit & { duplex: string });
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.success !== true) throw new Error("Meta did not confirm the file upload. Retry this upload from Exports.");
  } finally { stream.destroy(); }
}
