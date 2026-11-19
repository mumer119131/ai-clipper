import { getAuthUrl, isYoutubeConfigured } from "@/lib/youtube";
import { startPublisherOAuth } from "@/lib/publisher-oauth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const analytics = new URL(req.url).searchParams.get("analytics") === "1";
  return startPublisherOAuth(req, "youtube", isYoutubeConfigured(), (state) => getAuthUrl(state, analytics));
}
