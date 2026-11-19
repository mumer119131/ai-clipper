import { execFile } from "node:child_process";
import { open, stat } from "node:fs/promises";
import { promisify } from "node:util";
import { google } from "googleapis";
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { readAutopilotRun } from "@/lib/autopilot";
import { authedYoutubeClient } from "@/lib/youtube";
import { LEGACY_YOUTUBE_QUOTA, YOUTUBE_API_QUOTA, YOUTUBE_CHANNEL_LIMIT, YOUTUBE_RETRY_NOW, youtubeErrorReasons, youtubeQuotaFailure, type YoutubeErrorResponse } from "@/lib/youtube-quota";
import { isRenderedPath } from "./download";
import { availableYoutubeSlots, type YoutubeScheduleSettings } from "./youtube-schedule";

const exec = promisify(execFile);
const UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
const CHUNK_BYTES = 8 * 1024 * 1024;
const CHECK_DELAY = 60_000;

class UploadError extends Error {
  constructor(message: string, readonly retryable = false, readonly delay?: number, readonly quotaRetryAt?: Date) {
    super(message);
  }
}

async function checkExport(path: string) {
  const { stdout } = await exec("ffprobe", [
    "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", path,
  ], { timeout: 15_000, maxBuffer: 128 * 1024 });
  const { streams, format } = JSON.parse(stdout);
  const video = streams.find((stream: { codec_type: string }) => stream.codec_type === "video");
  const duration = Number(format?.duration);
  if (!video?.width || !video.height || video.width >= video.height || !streams.some((stream: { codec_type: string }) => stream.codec_type === "audio")
    || !Number.isFinite(duration) || duration <= 0 || duration > 180.1) {
    throw new UploadError("Export needs a playable vertical video, an audio track, and a duration of at most three minutes.");
  }
  await exec("ffmpeg", ["-v", "error", "-xerror", "-i", path, "-t", "2", "-f", "null", "-"], {
    timeout: 20_000, maxBuffer: 128 * 1024,
  });
}

async function reserveSlot(clipId: string, creatorChannelId: string, channelId: string, slots: string[]) {
  return db.$transaction(async (tx) => {
    const [slot] = await availableYoutubeSlots(tx, creatorChannelId, channelId, slots);
    if (!slot) throw new UploadError("All YouTube posting slots in the next 90 days are reserved.");
    await tx.youtubeUpload.update({ where: { clipId }, data: { slot } });
    return slot;
  });
}

function requestError(status: number, reasons: string[]) {
  const quota = youtubeQuotaFailure(reasons);
  if (quota) return new UploadError(quota.message, true, undefined, quota.retryAt);
  if (status === 401 || status === 403) return new UploadError("YouTube denied the request. Check the channel connection and permissions.");
  return new UploadError(`YouTube returned HTTP ${status}.`, status === 429 || status >= 500);
}

/** One due upload or status check, independent of the render worker. */
export async function processYoutubeUpload(): Promise<boolean> {
  const item = await db.youtubeUpload.findFirst({
    where: {
      status: { in: ["pending", "uploading", "checking"] },
      nextAttempt: { lte: new Date() },
      clip: { status: "done", video: { publishingPaused: false } },
      OR: [
        { videoId: { not: null } },
        { session: { not: null } },
        { clip: { qualityStatus: { in: ["passed", "approved"] } } },
      ],
    },
    include: { clip: { include: { video: true } } },
    orderBy: { nextAttempt: "asc" },
  });
  if (!item) return false;

  const { clipId, clip } = item;
  const where = { clipId };
  const claimed = await db.youtubeUpload.updateMany({
    where: { clipId, status: item.status, nextAttempt: item.nextAttempt,
      clip: { status: "done", video: { publishingPaused: false },
        ...(!item.videoId && !item.session ? { qualityStatus: { in: ["passed", "approved"] } } : {}) } },
    data: { status: item.videoId ? "checking" : "uploading", error: null, nextAttempt: new Date(Date.now() + 5 * 60_000) },
  });
  if (!claimed.count) return true;

  let youtubeId = item.videoId;
  try {
    // A manual retry probes one clip. The rest of the batch keeps its cooldown.
    const manualRetry = item.nextAttempt.getTime() === YOUTUBE_RETRY_NOW;
    if (!manualRetry && !youtubeId && !item.session) {
      const cooldown = await db.youtubeUpload.findFirst({
        where: {
          status: "pending", videoId: null, session: null, nextAttempt: { gt: new Date() },
          OR: [
            { error: YOUTUBE_API_QUOTA },
            { channelId: item.channelId, error: { in: [YOUTUBE_CHANNEL_LIMIT, LEGACY_YOUTUBE_QUOTA] } },
          ],
        },
        orderBy: { nextAttempt: "desc" },
        select: { error: true, nextAttempt: true },
      });
      if (cooldown) {
        await db.youtubeUpload.update({ where, data: { status: "pending", ...cooldown } });
        return true;
      }
    }
    const schedule = item.scheduleSettings
      ? JSON.parse(item.scheduleSettings) as YoutubeScheduleSettings
      : readAutopilotRun(clip.video.autopilot);
    if (!schedule) throw new UploadError("This clip is missing its YouTube upload settings.");
    if (clip.youtubeId && !item.videoId) throw new UploadError("This clip already has a YouTube upload.");
    const client = await authedYoutubeClient(clip.video.creatorChannelId, item.channelId);
    let slot = item.slot;

    if (!youtubeId) {
      if (!clip.filePath || !isRenderedPath(clip.filePath)) throw new UploadError("Render this clip before uploading it.");
      const filePath = clip.filePath;
      const { size } = await stat(filePath);
      if (!size || size > 2_147_483_647) throw new UploadError("Export file is empty or exceeds the upload size limit.");
      const { token } = await client.getAccessToken();
      if (!token) throw new UploadError("Reconnect the YouTube channel in Settings.");
      const request = async (url: string, options: RequestInit) => {
        const response = await fetch(url, {
          ...options,
          headers: { ...options.headers, Authorization: `Bearer ${token}` },
          redirect: "manual",
          signal: AbortSignal.timeout(120_000),
        });
        if ([200, 201, 308].includes(response.status)) return response;
        if (response.status === 404 && options.method === "PUT") {
          throw new UploadError("The saved upload session expired. Check YouTube Studio for this clip before clearing the session.");
        }
        const body = await response.json().catch(() => null);
        throw requestError(response.status, youtubeErrorReasons(body));
      };

      let session = item.session ? decrypt(item.session) : null;
      let offset = 0;
      if (session) {
        if (item.totalBytes !== size) throw new UploadError("The export changed during upload. Check the existing upload in YouTube Studio.");
        const probe = await request(session, {
          method: "PUT",
          headers: { "Content-Length": "0", "Content-Range": `bytes */${size}` },
        });
        if (probe.status === 308) {
          const acknowledged = /^bytes=0-(\d+)$/.exec(probe.headers.get("range") ?? "");
          offset = acknowledged ? Number(acknowledged[1]) + 1 : 0;
          if (offset >= size) throw new UploadError("YouTube is still confirming the upload.", true);
          if (slot && slot.getTime() <= Date.now() + 15 * 60_000) {
            throw new UploadError("The upload's reserved time is too close. Check the upload in YouTube Studio before rescheduling.");
          }
        } else {
          youtubeId = (await probe.json()).id;
          if (!youtubeId) throw new UploadError("YouTube did not return a video ID.", true);
        }
      } else {
        await checkExport(filePath);
        if (item.mode === "scheduled" && (!slot || slot.getTime() < Date.now() + 15 * 60_000)) {
          slot = await reserveSlot(clipId, clip.video.creatorChannelId, item.channelId, schedule.slots);
        }
        const tags: string[] = JSON.parse(clip.hashtags);
        const response = await request(UPLOAD_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Upload-Content-Length": String(size),
            "X-Upload-Content-Type": "video/mp4",
          },
          body: JSON.stringify({
            snippet: {
              title: (clip.ytTitle || clip.title).replace(/[<>]/g, "").trim().slice(0, 100) || "Video highlight",
              description: (clip.ytDescription || [clip.hook, clip.reason, tags.map((tag) => `#${tag}`).join(" ")].filter(Boolean).join("\n\n")).replace(/[<>]/g, "").slice(0, 5000),
              tags: tags.slice(0, 15),
              categoryId: "24",
            },
            status: {
              privacyStatus: item.mode === "public" ? "public" : "private",
              selfDeclaredMadeForKids: schedule.madeForKids,
              ...(slot && { publishAt: slot.toISOString() }),
            },
          }),
        });
        const location = response.headers.get("location");
        if (!location || !location.startsWith("https://www.googleapis.com/upload/youtube/")) {
          throw new UploadError("YouTube did not return a valid upload session.");
        }
        session = location;
        await db.youtubeUpload.update({ where, data: { session: encrypt(session), totalBytes: size } });
        if (manualRetry && [YOUTUBE_API_QUOTA, YOUTUBE_CHANNEL_LIMIT, LEGACY_YOUTUBE_QUOTA].includes(item.error ?? "")) {
          const now = new Date();
          await db.youtubeUpload.updateMany({
            where: {
              status: "pending", error: item.error, session: null, videoId: null, nextAttempt: { gt: now },
              ...(item.error !== YOUTUBE_API_QUOTA && { channelId: item.channelId }),
            },
            data: { nextAttempt: now, error: null },
          });
        }
      }

      if (!youtubeId && session) {
        const file = await open(filePath, "r");
        try {
          const buffer = Buffer.allocUnsafe(CHUNK_BYTES);
          while (offset < size) {
            const paused = await db.video.findUnique({ where: { id: clip.videoId }, select: { publishingPaused: true } });
            if (paused?.publishingPaused) {
              await db.youtubeUpload.update({ where, data: { status: "pending", nextAttempt: new Date() } });
              return true;
            }
            if (slot && slot.getTime() <= Date.now() + 15 * 60_000) {
              throw new UploadError("The upload's reserved time is too close. Check the upload in YouTube Studio before rescheduling.");
            }
            const length = Math.min(CHUNK_BYTES, size - offset);
            const { bytesRead } = await file.read(buffer, 0, length, offset);
            if (bytesRead !== length) throw new UploadError("The export changed during upload.");
            const response = await request(session, {
              method: "PUT",
              headers: {
                "Content-Type": "video/mp4",
                "Content-Length": String(length),
                "Content-Range": `bytes ${offset}-${offset + length - 1}/${size}`,
              },
              body: new Uint8Array(buffer.subarray(0, length)),
            });
            if (response.status !== 308) {
              youtubeId = (await response.json()).id;
              break;
            }
            const acknowledged = /^bytes=0-(\d+)$/.exec(response.headers.get("range") ?? "");
            const next = acknowledged ? Number(acknowledged[1]) + 1 : 0;
            if (next <= offset || next > offset + length) throw new UploadError("YouTube has not confirmed the uploaded bytes.", true);
            offset = next;
            await db.youtubeUpload.update({ where, data: { nextAttempt: new Date(Date.now() + 5 * 60_000) } });
          }
        } finally {
          await file.close();
        }
      }

      if (!youtubeId) throw new UploadError("YouTube did not confirm the upload.", true);
      await db.youtubeUpload.update({ where, data: { videoId: youtubeId, session: null, status: "checking", attempts: 0 } });
    }

    const yt = google.youtube({ version: "v3", auth: client });
    const result = await yt.videos.list({ id: [youtubeId], part: ["status"] }, { timeout: 20_000 });
    const status = result.data.items?.[0]?.status;
    if (status?.uploadStatus && ["failed", "rejected", "deleted"].includes(status.uploadStatus)) {
      throw new UploadError(`YouTube could not process the clip (${status.rejectionReason || status.failureReason || status.uploadStatus}).`);
    }
    if (status?.uploadStatus !== "processed") throw new UploadError("Waiting for YouTube to process the upload.", true, CHECK_DELAY);
    if (slot && (status.privacyStatus === "public" ? slot.getTime() > Date.now()
      : status.privacyStatus !== "private" || Date.parse(status.publishAt ?? "") !== slot.getTime())) {
      throw new UploadError("YouTube has the video but did not confirm its schedule. Check it in YouTube Studio.");
    }
    if (!slot && status.privacyStatus !== (item.mode === "public" ? "public" : "private")) throw new UploadError(item.mode === "public" ? "YouTube did not confirm public visibility. Check YouTube Studio and any API project publishing restrictions." : "YouTube did not confirm the video is private.");

    await db.$transaction(async (tx) => {
      await tx.clip.update({ where: { id: clipId }, data: {
        youtubeId, youtubeChannelId: item.channelId, youtubeUrl: `https://youtu.be/${youtubeId}`, scheduledAt: slot,
        publishedSnapshot: clip.publishedSnapshot ?? clip.renderSnapshot,
      } });
      await tx.youtubeUpload.update({ where, data: { status: "done", error: null, attempts: 0 } });
    });
  } catch (err) {
    const info = err as { response?: { status?: number; data?: YoutubeErrorResponse } };
    const failure = err instanceof UploadError ? err
      : info.response?.status ? requestError(info.response.status, youtubeErrorReasons(info.response.data))
        : err instanceof Error && ["TimeoutError", "AbortError", "TypeError"].includes(err.name)
          ? new UploadError("YouTube connection interrupted. Retrying the saved session.", true)
          : new UploadError(err instanceof Error && /^Reconnect|^No YouTube/.test(err.message) ? err.message : "Upload needs attention. Check the rendered file and YouTube connection.");
    const quotaRetryAt = failure.quotaRetryAt;
    if (quotaRetryAt) {
      await db.$transaction(async (tx) => {
        await tx.youtubeUpload.update({ where, data: {
          status: youtubeId ? "checking" : "pending",
          error: failure.message,
          attempts: 0,
          nextAttempt: quotaRetryAt,
        } });
        // A rejected insert applies to the channel or API project. Keep the
        // other pending uploads queued instead of sending the same requests.
        if (!youtubeId) {
          await tx.youtubeUpload.updateMany({
            where: {
              status: "pending", videoId: null, session: null,
              nextAttempt: { gt: new Date(YOUTUBE_RETRY_NOW) },
              OR: [
                { nextAttempt: { lt: quotaRetryAt } },
                { channelId: item.channelId, error: LEGACY_YOUTUBE_QUOTA },
              ],
              ...(failure.message === YOUTUBE_CHANNEL_LIMIT && { channelId: item.channelId }),
            },
            data: { error: failure.message, nextAttempt: quotaRetryAt },
          });
        }
      });
    } else {
      const waiting = failure.delay === CHECK_DELAY;
      const attempts = (item.videoId || !waiting ? item.attempts : 0) + 1;
      const retry = failure.retryable && attempts < (waiting ? 60 : 6);
      await db.youtubeUpload.update({ where, data: {
        status: retry ? waiting ? "checking" : "pending" : "attention",
        error: failure.message,
        attempts,
        nextAttempt: new Date(Date.now() + (failure.delay ?? Math.min(60_000 * 2 ** attempts, 30 * 60_000))),
      } });
    }
  }
  return true;
}
