import { codeChallenge, getAuthUrl, isTiktokConfigured } from "@/lib/tiktok";
import { startPublisherOAuth } from "@/lib/publisher-oauth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return startPublisherOAuth(req, "tiktok", isTiktokConfigured(), (state, verifier) => getAuthUrl(state, codeChallenge(verifier)));
}
