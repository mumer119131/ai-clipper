import { connectFromCode } from "@/lib/tiktok";
import { finishPublisherOAuth } from "@/lib/publisher-oauth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return finishPublisherOAuth(req, "tiktok", (code, channelId, verifier) => connectFromCode(code, verifier, channelId));
}
