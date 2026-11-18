import "server-only";
import { createHash } from "crypto";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import https from "https";
import { pipeline, Transform } from "stream";
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";

// Content Posting API (Direct Post). Docs: developers.tiktok.com/doc/content-posting-api
const OPEN = "https://open.tiktokapis.com";
const SCOPES = ["user.info.basic", "video.publish"];

// Strip any trailing slash so we never send http://host//api/... (which would
// fail to match the redirect URI registered in the TikTok app).
const APP_URL = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
export const REDIRECT_URI = `${APP_URL}/api/tiktok/callback`;

const PRIVACY_OPTIONS = [
  "PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY",
] as const;
export type TiktokPrivacy = (typeof PRIVACY_OPTIONS)[number];

export type TiktokCreator = {
  username: string;
  nickname: string;
  privacyOptions: TiktokPrivacy[];
  maxDuration: number;
};

export function isTiktokConfigured(): boolean {
  return Boolean(process.env.TIKTOK_CLIENT_KEY?.trim() && process.env.TIKTOK_CLIENT_SECRET?.trim());
}

function creds(): { key: string; secret: string } {
  // Trim to defend against stray whitespace/newlines pasted into .env
  const key = process.env.TIKTOK_CLIENT_KEY?.trim();
  const secret = process.env.TIKTOK_CLIENT_SECRET?.trim();
  if (!key || !secret) {
    throw new Error("TikTok is not configured. Set TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET.");
  }
  return { key, secret };
}

/**
 * PKCE code_challenge for a verifier. TikTok requires PKCE and — despite the
 * method being "S256" — expects the SHA-256 digest HEX-encoded (not base64url),
 * which is its documented quirk.
 */
export function codeChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("hex");
}

/**
 * TikTok consent URL. `state` is a CSRF token echoed back to the callback;
 * `challenge` is the PKCE code_challenge derived from the stored code_verifier.
 */
export function getAuthUrl(state: string, challenge: string): string {
  const { key } = creds();
  const p = new URLSearchParams({
    client_key: key,
    scope: SCOPES.join(","),
    response_type: "code",
    redirect_uri: REDIRECT_URI,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${p.toString()}`;
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  open_id?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
};

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const { key, secret } = creds();
  const res = await fetch(`${OPEN}/v2/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: key, client_secret: secret, ...params }).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json()) as TokenResponse;
  if (json.error) {
    throw new Error(`TikTok auth error: ${json.error_description || json.error}`);
  }
  return json;
}

/** Exchange the callback code (+ PKCE verifier) for tokens and persist the account. */
export async function connectFromCode(code: string, codeVerifier: string, creatorChannelId: string): Promise<void> {
  const t = await tokenRequest({
    code,
    grant_type: "authorization_code",
    redirect_uri: REDIRECT_URI,
    code_verifier: codeVerifier,
  });
  if (!t.access_token || !t.refresh_token || !t.open_id) {
    throw new Error("TikTok did not return the expected tokens.");
  }

  // Display name for the settings card (best-effort — needs user.info.basic)
  let displayName: string | null = null;
  try {
    const r = await fetch(`${OPEN}/v2/user/info/?fields=display_name`, {
      headers: { Authorization: `Bearer ${t.access_token}` },
    });
    const j = (await r.json()) as { data?: { user?: { display_name?: string } } };
    displayName = j.data?.user?.display_name ?? null;
  } catch {
    // profile fetch is optional; posting still works
  }

  await db.tiktokAccount.upsert({
    where: { id: creatorChannelId },
    create: {
      id: creatorChannelId,
      refreshToken: encrypt(t.refresh_token),
      openId: t.open_id ?? null,
      displayName,
    },
    update: {
      refreshToken: encrypt(t.refresh_token),
      openId: t.open_id ?? null,
      displayName,
    },
  });
}

export async function getConnectedAccount(creatorChannelId: string) {
  return db.tiktokAccount.findUnique({ where: { id: creatorChannelId } });
}

export async function disconnectTiktok(creatorChannelId: string): Promise<void> {
  await db.tiktokAccount.deleteMany({ where: { id: creatorChannelId } });
}

type ConnectedAccount = NonNullable<Awaited<ReturnType<typeof getConnectedAccount>>>;
type CachedToken = { key: string; value: Promise<string>; expiresAt: number };
const runtime = globalThis as typeof globalThis & { tiktokAccessTokens?: Map<string, CachedToken> };
const tokenCache = runtime.tiktokAccessTokens ??= new Map<string, CachedToken>();

/** Reuse the access token and share an in-flight refresh across status and posting requests. */
function accessToken(account: ConnectedAccount): Promise<string> {
  const cached = tokenCache.get(account.id);
  if (cached?.key === account.refreshToken && cached.expiresAt > Date.now()) return cached.value;

  const entry: CachedToken = {
    key: account.refreshToken,
    expiresAt: Infinity,
    value: Promise.resolve().then(refresh),
  };
  tokenCache.set(account.id, entry);
  return entry.value;

  async function refresh() {
    try {
      const currentToken = decrypt(account.refreshToken);
      const t = await tokenRequest({
        grant_type: "refresh_token",
        refresh_token: currentToken,
      });
      if (!t.access_token) throw new Error("TikTok session expired — reconnect in Settings.");
      if (t.refresh_token && t.refresh_token !== currentToken) {
        const nextKey = encrypt(t.refresh_token);
        const { count } = await db.tiktokAccount.updateMany({
          where: { id: account.id, refreshToken: account.refreshToken },
          data: { refreshToken: nextKey },
        });
        if (!count) throw new Error("The connected TikTok account changed. Try again.");
        entry.key = nextKey;
      }
      entry.expiresAt = Date.now() + Math.max(1, (t.expires_in ?? 60) - 30) * 1000;
      return t.access_token;
    } catch (err) {
      if (tokenCache.get(account.id) === entry) tokenCache.delete(account.id);
      throw err;
    }
  }
}

async function ttPost<T>(path: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(`${OPEN}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json()) as { data?: T; error?: { code?: string; message?: string } };
  if (!res.ok || (json.error?.code && json.error.code !== "ok") || !json.data) {
    throw new Error(`TikTok: ${json.error?.message || json.error?.code || res.status}`);
  }
  return json.data;
}

async function queryCreator(token: string) {
  const info = await ttPost<{
    creator_username?: string;
    creator_nickname?: string;
    privacy_level_options?: string[];
    max_video_post_duration_sec?: number;
    comment_disabled?: boolean;
    duet_disabled?: boolean;
    stitch_disabled?: boolean;
  }>("/v2/post/publish/creator_info/query/", token, {});
  if (!info.creator_username || !info.max_video_post_duration_sec) {
    throw new Error("TikTok did not return the connected account’s posting settings.");
  }
  return {
    username: info.creator_username,
    nickname: info.creator_nickname || info.creator_username,
    privacyOptions: PRIVACY_OPTIONS.filter((option) => info.privacy_level_options?.includes(option)),
    maxDuration: info.max_video_post_duration_sec,
    disableComment: Boolean(info.comment_disabled),
    disableDuet: Boolean(info.duet_disabled),
    disableStitch: Boolean(info.stitch_disabled),
  };
}

export async function getTiktokCreator(account: ConnectedAccount): Promise<TiktokCreator> {
  const { username, nickname, privacyOptions, maxDuration } = await queryCreator(await accessToken(account));
  return { username, nickname, privacyOptions, maxDuration };
}

export class TiktokUploadRejected extends Error {}

/** PUT the file to TikTok's signed upload URL (single chunk), reporting bytes sent. */
function uploadFile(
  uploadUrl: string,
  filePath: string,
  size: number,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const u = new URL(uploadUrl);
    let sent = 0;
    const counter = new Transform({
      transform(chunk, _enc, cb) {
        sent += chunk.length;
        if (onProgress && size > 0) onProgress(Math.min(0.99, sent / size));
        cb(null, chunk);
      },
    });
    const req = https.request(
      {
        method: "PUT",
        hostname: u.hostname,
        path: u.pathname + u.search,
        headers: {
          "Content-Type": "video/mp4",
          "Content-Length": String(size),
          "Content-Range": `bytes 0-${size - 1}/${size}`,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (d) => chunks.push(d));
        res.on("end", () => {
          const status = res.statusCode ?? 0;
          if (status >= 200 && status < 300) resolve();
          else {
            const message = `TikTok upload failed (${status}): ${Buffer.concat(chunks).toString().slice(0, 200)}`;
            const ErrorType = status >= 400 && status < 500 && status !== 408 ? TiktokUploadRejected : Error;
            reject(new ErrorType(message));
          }
        });
      },
    );
    req.on("error", reject);
    req.setTimeout(60_000, () => req.destroy(new Error("TikTok upload timed out.")));
    pipeline(createReadStream(filePath), counter, req, (err) => {
      if (err) reject(err);
    });
  });
}

/** Persist the submission ID before sending bytes so status can be recovered after disconnects. */
export async function submitTiktokClip(opts: {
  account: ConnectedAccount;
  creatorUsername: string;
  filePath: string;
  duration: number;
  caption: string;
  privacy: string;
  onSubmitted: (publishId: string) => Promise<void>;
  onProgress?: (fraction: number) => void;
}): Promise<string> {
  const token = await accessToken(opts.account);
  const creator = await queryCreator(token);
  if (creator.username !== opts.creatorUsername) {
    throw new Error("The connected TikTok account changed. Reopen the posting dialog.");
  }
  const privacy = creator.privacyOptions.find((option) => option === opts.privacy);
  if (!privacy) throw new Error("TikTok no longer offers that visibility. Reopen the posting dialog.");
  if (opts.duration > creator.maxDuration) {
    throw new Error(`This TikTok account accepts videos up to ${creator.maxDuration} seconds.`);
  }

  const size = (await stat(opts.filePath)).size;
  const init = await ttPost<{ publish_id: string; upload_url: string }>(
    "/v2/post/publish/video/init/",
    token,
    {
      post_info: {
        title: opts.caption.slice(0, 2200),
        privacy_level: privacy,
        disable_comment: creator.disableComment,
        disable_duet: creator.disableDuet,
        disable_stitch: creator.disableStitch,
      },
      source_info: {
        source: "FILE_UPLOAD",
        video_size: size,
        chunk_size: size,
        total_chunk_count: 1,
      },
    },
  );

  if (!init.publish_id || !init.upload_url) throw new Error("TikTok did not return an upload session.");
  await opts.onSubmitted(init.publish_id);
  await uploadFile(init.upload_url, opts.filePath, size, opts.onProgress);
  return init.publish_id;
}

export async function getTiktokPostStatus(account: ConnectedAccount, publishId: string) {
  const token = await accessToken(account);
  const post = await ttPost<{
    status?: string;
    fail_reason?: string;
    publicaly_available_post_id?: string[];
  }>("/v2/post/publish/status/fetch/", token, { publish_id: publishId });

  if (post.status === "FAILED") {
    return { status: "failed", error: post.fail_reason ?? "TikTok couldn’t publish this clip." } as const;
  }
  if (post.status === "PUBLISH_COMPLETE") {
    const postId = post.publicaly_available_post_id?.[0];
    const creator = postId ? await queryCreator(token).catch(() => null) : null;
    const url = creator ? `https://www.tiktok.com/@${encodeURIComponent(creator.username)}/video/${postId}` : null;
    return { status: "published", url } as const;
  }
  if (post.status === "PROCESSING_DOWNLOAD") {
    return { status: "processing" } as const;
  }
  return null;
}
