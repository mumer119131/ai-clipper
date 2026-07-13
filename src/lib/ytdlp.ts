import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);

export type VideoMetadata = {
  ytId: string;
  url: string;
  title: string;
  channel: string | null;
  duration: number;
  thumbnail: string | null;
  isLive: boolean;
  hasSubtitles: boolean;
};

const YT_URL_RE =
  /^https?:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|live\/|shorts\/)|youtu\.be\/)[\w-]{6,}/;

export function isYoutubeUrl(url: string): boolean {
  return YT_URL_RE.test(url.trim());
}

export async function fetchMetadata(url: string): Promise<VideoMetadata> {
  const { stdout } = await exec(
    "yt-dlp",
    ["--dump-json", "--no-playlist", "--no-download", url.trim()],
    { maxBuffer: 64 * 1024 * 1024, timeout: 60_000 },
  );
  const info = JSON.parse(stdout);

  const autoCaptions = info.automatic_captions ?? {};
  const subtitles = info.subtitles ?? {};

  return {
    ytId: info.id,
    url: info.webpage_url ?? url,
    title: info.title ?? "Untitled",
    channel: info.channel ?? info.uploader ?? null,
    duration: Math.round(info.duration ?? 0),
    thumbnail: info.thumbnail ?? null,
    isLive: Boolean(info.is_live),
    hasSubtitles: Object.keys(subtitles).length > 0 || Object.keys(autoCaptions).length > 0,
  };
}

export function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}
