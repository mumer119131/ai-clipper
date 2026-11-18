import { getAuthUrl, isYoutubeConfigured } from "@/lib/youtube";
import { startPublisherOAuth } from "@/lib/publisher-oauth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return startPublisherOAuth(req, "youtube", isYoutubeConfigured(), getAuthUrl);
}
