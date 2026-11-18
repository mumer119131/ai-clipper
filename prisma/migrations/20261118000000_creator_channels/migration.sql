CREATE TABLE "CreatorChannel" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "instagramUrl" TEXT,
    "facebookUrl" TEXT
);

INSERT INTO "CreatorChannel" ("id", "name")
VALUES ('default', COALESCE((SELECT NULLIF(TRIM("channelTitle"), '') FROM "YoutubeAccount" WHERE "id" = 'default'), 'Main channel'));

PRAGMA foreign_keys=OFF;
ALTER TABLE "Video" ADD COLUMN "creatorChannelId" TEXT NOT NULL DEFAULT 'default' REFERENCES "CreatorChannel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
PRAGMA foreign_keys=ON;

UPDATE "Video" SET "autopilotKey" = 'default:' || "autopilotKey" WHERE "autopilotKey" IS NOT NULL;
CREATE INDEX "Video_creatorChannelId_updatedAt_idx" ON "Video"("creatorChannelId", "updatedAt");
ALTER TABLE "Clip" ADD COLUMN "youtubeChannelId" TEXT;
ALTER TABLE "Clip" ADD COLUMN "tiktokScheduledAt" DATETIME;
ALTER TABLE "Clip" ADD COLUMN "tiktokSchedule" TEXT;
UPDATE "Clip" SET "youtubeChannelId" = (
    SELECT "channelId" FROM "YoutubeUpload" WHERE "clipId" = "Clip"."id"
) WHERE "youtubeId" IS NOT NULL;
CREATE INDEX "Clip_tiktokStatus_tiktokScheduledAt_idx" ON "Clip"("tiktokStatus", "tiktokScheduledAt");
CREATE UNIQUE INDEX "YoutubeAccount_channelId_key" ON "YoutubeAccount"("channelId");
CREATE UNIQUE INDEX "TiktokAccount_openId_key" ON "TiktokAccount"("openId");
