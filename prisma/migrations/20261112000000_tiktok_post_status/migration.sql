ALTER TABLE "Clip" ADD COLUMN "tiktokStatus" TEXT;
ALTER TABLE "Clip" ADD COLUMN "tiktokError" TEXT;
ALTER TABLE "Clip" ADD COLUMN "tiktokCheckedAt" DATETIME;
ALTER TABLE "Clip" ADD COLUMN "tiktokOpenId" TEXT;

UPDATE "Clip"
SET "tiktokStatus" = CASE WHEN "tiktokUrl" IS NOT NULL THEN 'published' ELSE 'processing' END
WHERE "tiktokPublishId" IS NOT NULL;
