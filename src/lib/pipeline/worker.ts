import { db } from "@/lib/db";
import { processJob } from "./runner";
import { processYoutubeUpload } from "./youtube-upload";
import { processDueTiktokPost } from "@/lib/tiktok-publishing";
import { processQualityReview } from "@/lib/quality-review";
import { processYoutubeMetrics } from "@/lib/youtube-metrics";
import { processDueMetaReel, recoverMetaReels } from "@/lib/meta-publishing";

import { processReupload, reconcileReuploads } from "@/lib/reuploader/service";
import { startDiscordBot } from "@/lib/reuploader/discord";

const globalState = globalThis as unknown as { __aiClipperWorker?: boolean };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * In-process job worker: polls the DB for queued jobs and runs them one at a
 * time. Started once per server boot from instrumentation.ts. Jobs left in
 * "running" state by a previous (killed/restarted) server are re-queued.
 */
export function startWorker(): void {
  if (globalState.__aiClipperWorker) return;
  globalState.__aiClipperWorker = true;

  async function pollPublishing(name: string, processNext: () => Promise<boolean>) {
    for (;;) {
      try {
        if (!(await processNext())) await sleep(3000);
      } catch (err) {
        console.error(`[worker] ${name} queue error:`, err);
        await sleep(5000);
      }
    }
  }
  startDiscordBot();
  void pollPublishing("Reuploader", processReupload);
  void pollPublishing("Reuploader status", reconcileReuploads);
  void pollPublishing("YouTube", processYoutubeUpload);
  void pollPublishing("TikTok", processDueTiktokPost);
  void (async () => {
    for (;;) {
      try { await recoverMetaReels(); break; }
      catch { await sleep(5000); }
    }
    await pollPublishing("Meta Reels", processDueMetaReel);
  })();
  void pollPublishing("Quality review", processQualityReview);
  void pollPublishing("YouTube results", processYoutubeMetrics);

  void (async () => {
    try {
      await db.job.updateMany({ where: { status: "running" }, data: { status: "queued" } });
    } catch {
      // DB may not be migrated yet on first boot — the loop below will retry
    }

    console.log("[worker] AI Clipper job worker started");
    for (;;) {
      try {
        const job = await db.job.findFirst({
          where: { status: "queued" },
          orderBy: { createdAt: "asc" },
        });
        if (job) {
          console.log(`[worker] picking up job ${job.id}`);
          await processJob(job.id);
        } else {
          await sleep(3000);
        }
      } catch (err) {
        console.error("[worker] loop error:", err);
        await sleep(5000);
      }
    }
  })();
}
