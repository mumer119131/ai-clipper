import "server-only";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Transform } from "stream";
import { google } from "googleapis";

type OAuth2 = InstanceType<typeof google.auth.OAuth2>;
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
];
export const YOUTUBE_ANALYTICS_SCOPE = "https://www.googleapis.com/auth/yt-analytics.readonly";

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const REDIRECT_URI = `${APP_URL}/api/youtube/callback`;

export function isYoutubeConfigured(): boolean {
  return Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET);
}

function oauthClient(): OAuth2 {
  if (!isYoutubeConfigured()) {
    throw new Error("YouTube is not configured. Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET.");
  }
  return new google.auth.OAuth2(
    process.env.YOUTUBE_CLIENT_ID,
    process.env.YOUTUBE_CLIENT_SECRET,
    REDIRECT_URI,
  );
}

/** Google consent URL. `access_type=offline` + `prompt=consent` force a refresh token. */
export function getAuthUrl(state: string, analytics = false): string {
  return oauthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent select_account",
    scope: analytics ? [...SCOPES, YOUTUBE_ANALYTICS_SCOPE] : SCOPES,
    include_granted_scopes: true,
    state,
  });
}

/** Exchange the callback code for tokens and persist the connected channel. */
export async function connectFromCode(code: string, creatorChannelId: string): Promise<void> {
  const client = oauthClient();
  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error("Google did not return a refresh token. Revoke access and reconnect.");
  }
  client.setCredentials(tokens);

  const yt = google.youtube({ version: "v3", auth: client });
  const res = await yt.channels.list({ part: ["snippet"], mine: true });
  const channel = res.data.items?.[0];
  const channelId = channel?.id;
  if (!channelId) throw new Error("YouTube did not return a channel ID.");
  const channelTitle = channel.snippet?.title ?? null;

  const refreshToken = encrypt(tokens.refresh_token);
  await db.$transaction(async (tx) => {
    const existing = await tx.youtubeAccount.findUnique({ where: { id: creatorChannelId }, select: { channelId: true, analyticsEnabled: true } });
    const analyticsEnabled = tokens.scope ? tokens.scope.split(" ").includes(YOUTUBE_ANALYTICS_SCOPE)
      : existing?.analyticsEnabled ?? false;
    await tx.youtubeAccount.upsert({
      where: { id: creatorChannelId },
      create: { id: creatorChannelId, refreshToken, channelId, channelTitle, analyticsEnabled },
      update: { refreshToken, channelId, channelTitle, analyticsEnabled, metricsCheckedAt: null, metricsError: null,
        ...(existing?.channelId !== channelId && { autopilotPreset: null }) },
    });
  });
}

export async function getConnectedAccount(creatorChannelId: string) {
  return db.youtubeAccount.findUnique({ where: { id: creatorChannelId } });
}

export async function disconnectYoutube(creatorChannelId: string): Promise<void> {
  await db.youtubeAccount.deleteMany({ where: { id: creatorChannelId } });
}

/** An OAuth client primed with the stored refresh token (auto-refreshes access token). */
export async function authedYoutubeClient(creatorChannelId: string, channelId?: string | null): Promise<OAuth2> {
  const account = await getConnectedAccount(creatorChannelId);
  if (!account) throw new Error("No YouTube account connected.");
  if (channelId !== undefined && account.channelId !== channelId) throw new Error("Reconnect the YouTube channel selected for this project.");
  const client = oauthClient();
  client.setCredentials({ refresh_token: decrypt(account.refreshToken) });
  return client;
}

export type UploadResult = { videoId: string; url: string };

/** Upload a rendered clip to YouTube. Returns the new video's id + URL.
 *  When `publishAt` (RFC3339 UTC) is set, the video uploads as private and
 *  YouTube publishes it automatically at that time. */
export async function uploadClip(opts: {
  creatorChannelId: string;
  channelId: string | null;
  filePath: string;
  title: string;
  description: string;
  tags: string[];
  privacy: "private" | "unlisted" | "public";
  publishAt?: string;
  /** Reports upload fraction 0..1 as bytes flow to YouTube. */
  onProgress?: (fraction: number) => void;
}): Promise<UploadResult> {
  const client = await authedYoutubeClient(opts.creatorChannelId, opts.channelId);
  const yt = google.youtube({ version: "v3", auth: client });

  // publishAt requires the video to be private at upload time
  const status: Record<string, unknown> = {
    privacyStatus: opts.publishAt ? "private" : opts.privacy,
    selfDeclaredMadeForKids: false,
  };
  if (opts.publishAt) status.publishAt = opts.publishAt;

  // Count bytes as the file streams to YouTube. Clamp to 0.99 so the bar
  // doesn't hit 100% before YouTube finishes processing the upload.
  const total = (await stat(opts.filePath)).size;
  let sent = 0;
  const counter = new Transform({
    transform(chunk, _enc, cb) {
      sent += chunk.length;
      if (opts.onProgress && total > 0) opts.onProgress(Math.min(0.99, sent / total));
      cb(null, chunk);
    },
  });
  const body = createReadStream(opts.filePath).pipe(counter);

  const res = await yt.videos.insert({
    part: ["snippet", "status"],
    requestBody: {
      snippet: {
        title: opts.title.slice(0, 100),
        description: opts.description.slice(0, 5000),
        tags: opts.tags.slice(0, 15),
        categoryId: "24", // Entertainment
      },
      status,
    },
    media: { body },
  });

  const videoId = res.data.id;
  if (!videoId) throw new Error("YouTube did not return a video id.");
  return { videoId, url: `https://youtu.be/${videoId}` };
}
