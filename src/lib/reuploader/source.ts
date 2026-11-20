export type ReuploadPlatform = "youtube" | "facebook" | "instagram";
export const REUPLOAD_PLATFORMS: ReuploadPlatform[] = ["youtube", "facebook", "instagram"];
export type Destination = { platform: ReuploadPlatform; id: string; name: string };
export type Delivery = "now" | "schedule" | "review";

/** Only public video permalinks. Never pass arbitrary URLs to yt-dlp. */
export function reuploadSource(input: string) {
  if (typeof input !== "string" || input.length > 2048) throw Error("Enter a video link.");
  let url: URL;
  try { url = new URL(input.trim()); } catch { throw Error("Enter a complete HTTPS video link."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port) throw Error("Use an HTTPS link without credentials or a custom port.");
  const host = url.hostname.replace(/^(www\.|m\.|mobile\.)/, "");
  let id: string | undefined;
  if (["youtube.com", "youtu.be"].includes(host)) {
    id = host === "youtu.be" ? /^\/([\w-]{11})\/?$/.exec(url.pathname)?.[1]
      : url.pathname === "/watch" ? url.searchParams.get("v") ?? undefined : /^\/(?:shorts|live)\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return { platform: "youtube", id, url: `https://www.youtube.com/watch?v=${id}` };
  }
  if (["x.com", "twitter.com"].includes(host)) {
    id = /^\/(?:[\w]+|i\/web)\/status\/(\d{1,30})(?:\/video\/\d+)?\/?$/.exec(url.pathname)?.[1];
    if (id) return { platform: "x", id, url: `https://x.com/i/web/status/${id}` };
  }
  if (host === "instagram.com") {
    id = /^\/(?:p|reel|reels)\/([\w-]{1,64})\/?$/.exec(url.pathname)?.[1];
    if (id) return { platform: "instagram", id, url: `https://www.instagram.com/p/${id}/` };
  }
  throw Error("Use a YouTube video, X post, or Instagram Reel/post permalink. Profiles and playlists are unsupported.");
}
export function parsePlatforms(value: string): ReuploadPlatform[] {
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed) || !parsed.length || parsed.length > 3 || parsed.some(p => !REUPLOAD_PLATFORMS.includes(p)) || new Set(parsed).size !== parsed.length) throw Error("Choose at least one supported destination.");
  return parsed;
}

export const REUPLOAD_ACTIONS = ["approve-now", "approve-schedule", "retry", "retry-youtube", "retry-facebook", "retry-instagram", "cancel"] as const;
export type ReuploadAction = typeof REUPLOAD_ACTIONS[number];
