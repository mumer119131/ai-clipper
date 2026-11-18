import { connectFromCode } from "@/lib/youtube";
import { finishPublisherOAuth } from "@/lib/publisher-oauth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return finishPublisherOAuth(req, "youtube", connectFromCode);
}
