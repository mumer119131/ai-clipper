import { execFile } from "child_process";
import { promisify } from "util";
import { compactContext, MAX_SOURCE_DESCRIPTION } from "./pipeline/editorial-context";

const exec = promisify(execFile);

export type VideoMetadata = {
  ytId: string;
  url: string;
  title: string;
  channel: string | null;
  sourceDescription?: string | null;
  duration: number;
  thumbnail: string | null;
  isLive: boolean;
  hasSubtitles: boolean;
};

type SubtitleTracks = Record<string, { ext?: string }[]>;
type YoutubeInfo = {
  id: string;
  webpage_url?: string;
  title?: string;
  channel?: string;
  uploader?: string;
  description?: string;
  duration?: number;
  thumbnail?: string;
  is_live?: boolean;
  subtitles?: SubtitleTracks;
  automatic_captions?: SubtitleTracks;
};

const YT_URL_RE =
  /^https?:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|live\/|shorts\/)|youtu\.be\/)[\w-]{6,}/;

export function isYoutubeUrl(url: string): boolean {
  return YT_URL_RE.test(url.trim());
}

export async function fetchYoutubeInfo(url: string, signal?: AbortSignal): Promise<YoutubeInfo> {
  const { stdout } = await exec(
    "yt-dlp",
    ["--dump-json", "--no-playlist", "--no-download", url.trim()],
    { maxBuffer: 64 * 1024 * 1024, timeout: 60_000, signal, windowsHide: true },
  );
  return JSON.parse(stdout);
}

export function preferredCaptionTrack(info: YoutubeInfo) {
  const json3Languages = (tracks?: SubtitleTracks) =>
    Object.entries(tracks ?? {})
      .filter(([language, formats]) =>
        language !== "live_chat" && /^[a-zA-Z0-9][\w-]*$/.test(language) &&
        Array.isArray(formats) && formats.some((format) => format.ext === "json3"),
      )
      .map(([language]) => language);

  const manual = json3Languages(info.subtitles);
  const automatic = json3Languages(info.automatic_captions);
  const englishVariant = (language: string) => /^en-[A-Z]{2}$/.test(language);
  const englishManual = manual.find((language) => language === "en") ?? manual.find(englishVariant);
  if (englishManual) return { language: englishManual, automatic: false };

  const englishAutomatic = ["en-orig", "en"].find((language) => automatic.includes(language)) ??
    automatic.find(englishVariant);
  if (englishAutomatic) return { language: englishAutomatic, automatic: true };
  if (manual.length) return { language: manual[0], automatic: false };

  const language = automatic.find((code) => code.endsWith("-orig")) ?? automatic[0];
  return language ? { language, automatic: true } : null;
}

export async function fetchMetadata(url: string): Promise<VideoMetadata> {
  const info = await fetchYoutubeInfo(url);
  return {
    ytId: info.id,
    url: info.webpage_url ?? url,
    title: info.title ?? "Untitled",
    channel: info.channel ?? info.uploader ?? null,
    sourceDescription: compactContext(info.description, MAX_SOURCE_DESCRIPTION) || null,
    duration: Math.round(info.duration ?? 0),
    thumbnail: info.thumbnail ?? null,
    isLive: Boolean(info.is_live),
    hasSubtitles: preferredCaptionTrack(info) !== null,
  };
}
