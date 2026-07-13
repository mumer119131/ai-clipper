-- AlterTable
ALTER TABLE "Clip" ADD COLUMN "youtubeId" TEXT;
ALTER TABLE "Clip" ADD COLUMN "youtubeUrl" TEXT;

-- CreateTable
CREATE TABLE "YoutubeAccount" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "refreshToken" TEXT NOT NULL,
    "channelId" TEXT,
    "channelTitle" TEXT,
    "connectedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
