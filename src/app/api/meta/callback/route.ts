import { connectMetaFromCode, metaStartUrl } from "@/lib/meta";
import { finishPublisherOAuth } from "@/lib/publisher-oauth";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  return finishPublisherOAuth(req, "meta", connectMetaFromCode, (channelId) => {
    const url = new URL("/api/meta/complete", process.env.APP_URL || "http://localhost:3000");
    url.search = new URL(metaStartUrl(channelId)).search;
    return url.toString();
  });
}
