import "server-only";
import { createHash } from "crypto";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import https from "https";
import { Transform } from "stream";
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";

// Content Posting API (Direct Post). Docs: developers.tiktok.com/doc/content-posting-api
const OPEN = "https://open.tiktokapis.com";
const SCOPES = ["user.info.basic", "video.publish"];

// Strip any trailing slash so we never send http://host//api/... (which would
// fail to match the redirect URI registered in the TikTok app).
const APP_URL = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
export const REDIRECT_URI = `${APP_URL}/api/tiktok/callback`;

export type TiktokPrivacy =
  | "PUBLIC_TO_EVERYONE"
  | "MUTUAL_FOLLOW_FRIENDS"
  | "FOLLOWER_OF_CREATOR"
  | "SELF_ONLY";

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
  });
  const json = (await res.json()) as TokenResponse;
  if (json.error) {
    throw new Error(`TikTok auth error: ${json.error_description || json.error}`);
  }
  return json;
}

/** Exchange the callback code (+ PKCE verifier) for tokens and persist the account. */
export async function connectFromCode(code: string, codeVerifier: string): Promise<void> {
  const t = await tokenRequest({
    code,
    grant_type: "authorization_code",
    redirect_uri: REDIRECT_URI,
    code_verifier: codeVerifier,
  });
  if (!t.access_token || !t.refresh_token) {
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
    where: { id: "default" },
    create: {
      id: "default",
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

export async function getConnectedAccount() {
  return db.tiktokAccount.findUnique({ where: { id: "default" } });
}

export async function disconnectTiktok(): Promise<void> {
  await db.tiktokAccount.deleteMany({});
}

/**
 * Fresh access token from the stored refresh token. TikTok ROTATES refresh
 * tokens on every refresh, so we persist the new one each time.
 */
async function accessToken(): Promise<string> {
  const account = await getConnectedAccount();
  if (!account) throw new Error("No TikTok account connected.");
  const t = await tokenRequest({
    grant_type: "refresh_token",
    refresh_token: decrypt(account.refreshToken),
  });
  if (!t.access_token) throw new Error("TikTok session expired — reconnect in Settings.");
  if (t.refresh_token) {
    await db.tiktokAccount.update({
      where: { id: "default" },
      data: { refreshToken: encrypt(t.refresh_token) },
    });
  }
  return t.access_token;
}

async function ttPost<T>(path: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(`${OPEN}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json()) as { data?: T; error?: { code?: string; message?: string } };
  if (json.error && json.error.code && json.error.code !== "ok") {
    throw new Error(`TikTok: ${json.error.message || json.error.code}`);
  }
  return json.data as T;
}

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
          else
            reject(
              new Error(
                `TikTok upload failed (${status}): ${Buffer.concat(chunks).toString().slice(0, 200)}`,
              ),
            );
        });
      },
    );
    req.on("error", reject);
    createReadStream(filePath).pipe(counter).pipe(req);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type PublishResult = { publishId: string; url: string | null };

/**
 * Direct-post a rendered clip to TikTok: query creator info (required, and it
 * tells us which privacy levels are allowed), init the upload, PUT the file,
 * then poll until TikTok finishes processing.
 */
export async function publishClip(opts: {
  filePath: string;
  caption: string;
  privacy?: TiktokPrivacy;
  onProgress?: (fraction: number) => void;
  onStatus?: (status: string) => void;
}): Promise<PublishResult> {
  const token = await accessToken();

  // 1. Creator info — mandatory before a direct post; returns allowed privacy
  //    levels (unaudited/sandbox apps are typically limited to SELF_ONLY).
  const info = await ttPost<{ privacy_level_options?: string[] }>(
    "/v2/post/publish/creator_info/query/",
    token,
    undefined,
  );
  const allowed = info?.privacy_level_options ?? ["SELF_ONLY"];
  const privacy =
    opts.privacy && allowed.includes(opts.privacy)
      ? opts.privacy
      : allowed.includes("SELF_ONLY")
        ? "SELF_ONLY"
        : allowed[0];

  // 2. Init the direct post (single chunk — our clips are small)
  const size = (await stat(opts.filePath)).size;
  const init = await ttPost<{ publish_id: string; upload_url: string }>(
    "/v2/post/publish/video/init/",
    token,
    {
      post_info: {
        title: opts.caption.slice(0, 2200),
        privacy_level: privacy,
        disable_comment: false,
        disable_duet: false,
        disable_stitch: false,
      },
      source_info: {
        source: "FILE_UPLOAD",
        video_size: size,
        chunk_size: size,
        total_chunk_count: 1,
      },
    },
  );

  // 3. Upload the bytes
  await uploadFile(init.upload_url, opts.filePath, size, opts.onProgress);
  opts.onStatus?.("processing");

  // 4. Poll until done (uploads land in the account; SELF_ONLY has no public URL)
  for (let i = 0; i < 40; i++) {
    await sleep(2500);
    const st = await ttPost<{ status?: string; fail_reason?: string; publicaly_available_post_id?: string[] }>(
      "/v2/post/publish/status/fetch/",
      token,
      { publish_id: init.publish_id },
    );
    const status = st?.status ?? "PROCESSING_UPLOAD";
    opts.onStatus?.(status);
    if (status === "PUBLISH_COMPLETE") {
      const postId = st?.publicaly_available_post_id?.[0];
      const url = postId ? `https://www.tiktok.com/@me/video/${postId}` : null;
      return { publishId: init.publish_id, url };
    }
    if (status === "FAILED") {
      throw new Error(`TikTok publish failed: ${st?.fail_reason ?? "unknown reason"}`);
    }
  }
  // Still processing after our polling window — treat as submitted.
  return { publishId: init.publish_id, url: null };
}
