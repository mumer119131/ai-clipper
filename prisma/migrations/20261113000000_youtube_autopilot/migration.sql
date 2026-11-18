ALTER TABLE "Video" ADD COLUMN "autopilotKey" TEXT;
ALTER TABLE "Video" ADD COLUMN "autopilot" TEXT;
ALTER TABLE "Video" ADD COLUMN "publishingPaused" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Video_autopilotKey_key" ON "Video"("autopilotKey");
ALTER TABLE "YoutubeAccount" ADD COLUMN "autopilotPreset" TEXT;

CREATE TABLE "YoutubeUpload" (
    "clipId" TEXT NOT NULL PRIMARY KEY,
    "channelId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "slot" DATETIME,
    "session" TEXT,
    "totalBytes" INTEGER,
    "videoId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttempt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "YoutubeUpload_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "Clip" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "YoutubeUpload_channelId_slot_key" ON "YoutubeUpload"("channelId", "slot");
CREATE INDEX "YoutubeUpload_status_nextAttempt_idx" ON "YoutubeUpload"("status", "nextAttempt");
