export const YOUTUBE_API_QUOTA = "The Google Cloud project's YouTube API quota was reached.";
export const YOUTUBE_CHANNEL_LIMIT = "The YouTube channel's daily upload limit was reached.";
export const LEGACY_YOUTUBE_QUOTA = "YouTube upload quota reached. Retrying later.";
// A due timestamp reserved for an explicit retry so it can probe a cooldown.
export const YOUTUBE_RETRY_NOW = 0;

const HOUR = 60 * 60_000;
const pacificDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function youtubeQuotaFailure(reasons: string[], now = Date.now()) {
  if (reasons.includes("uploadLimitExceeded")) {
    return { message: YOUTUBE_CHANNEL_LIMIT, retryAt: new Date(now + 24 * HOUR) };
  }
  if (reasons.some((reason) => reason === "quotaExceeded" || reason === "dailyLimitExceeded")) {
    // Find the next Pacific midnight by calendar date. The offset can change
    // with daylight saving time. Give the reset a five-minute buffer.
    const today = pacificDate.format(now);
    let midnight = Math.floor(now / HOUR) * HOUR + HOUR;
    while (pacificDate.format(midnight) === today) midnight += HOUR;
    return { message: YOUTUBE_API_QUOTA, retryAt: new Date(midnight + 5 * 60_000) };
  }
  return null;
}

export type YoutubeErrorResponse = { error?: { errors?: { reason?: string }[] } };

export function youtubeErrorReasons(body: YoutubeErrorResponse | null | undefined) {
  const errors = body?.error?.errors;
  return Array.isArray(errors) ? errors.flatMap((error) => typeof error?.reason === "string" ? [error.reason] : []) : [];
}
