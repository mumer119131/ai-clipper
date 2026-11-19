ALTER TABLE "CreatorChannel" ADD COLUMN "streamerName" TEXT;
CREATE TABLE "SystemSettings" ("id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default', "downloadConcurrency" INTEGER NOT NULL DEFAULT 3, "renderConcurrency" INTEGER NOT NULL DEFAULT 1);
