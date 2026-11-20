-- CreateTable
CREATE TABLE "DiscordSettings" (
    "revision" INTEGER NOT NULL DEFAULT 0,
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "token" TEXT,
    "applicationId" TEXT NOT NULL DEFAULT '',
    "guildId" TEXT NOT NULL DEFAULT '',
    "allowedUsers" TEXT NOT NULL DEFAULT '[]',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'disabled',
    "error" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ReuploadRoute" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "discordChannelId" TEXT NOT NULL,
    "creatorChannelId" TEXT NOT NULL,
    "platforms" TEXT NOT NULL,
    "delivery" TEXT NOT NULL DEFAULT 'review',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReuploadRoute_creatorChannelId_fkey" FOREIGN KEY ("creatorChannelId") REFERENCES "CreatorChannel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReuploadJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "creatorChannelId" TEXT NOT NULL,
    "routeName" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "sourcePlatform" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "destinations" TEXT NOT NULL,
    "delivery" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress" REAL NOT NULL DEFAULT 0,
    "title" TEXT NOT NULL DEFAULT '',
    "caption" TEXT NOT NULL DEFAULT '',
    "error" TEXT,
    "results" TEXT NOT NULL DEFAULT '{}',
    "videoId" TEXT,
    "requestedBy" TEXT,
    "interactionId" TEXT,
    "discordChannelId" TEXT,
    "discordMessageId" TEXT,
    "notifiedState" TEXT,
    "notifiedAt" DATETIME,
    "leaseUntil" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ReuploadJob_creatorChannelId_fkey" FOREIGN KEY ("creatorChannelId") REFERENCES "CreatorChannel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReuploadJob_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Video" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sourceType" TEXT NOT NULL DEFAULT 'clipper',
    "ytId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "channel" TEXT,
    "sourceDescription" TEXT,
    "duration" INTEGER NOT NULL,
    "thumbnail" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "settings" TEXT NOT NULL DEFAULT '{}',
    "autopilotKey" TEXT,
    "autopilot" TEXT,
    "publishingPaused" BOOLEAN NOT NULL DEFAULT false,
    "creatorChannelId" TEXT NOT NULL DEFAULT 'default',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Video_creatorChannelId_fkey" FOREIGN KEY ("creatorChannelId") REFERENCES "CreatorChannel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Video" ("autopilot", "autopilotKey", "channel", "createdAt", "creatorChannelId", "duration", "id", "publishingPaused", "settings", "sourceDescription", "status", "thumbnail", "title", "updatedAt", "url", "ytId") SELECT "autopilot", "autopilotKey", "channel", "createdAt", "creatorChannelId", "duration", "id", "publishingPaused", "settings", "sourceDescription", "status", "thumbnail", "title", "updatedAt", "url", "ytId" FROM "Video";
DROP TABLE "Video";
ALTER TABLE "new_Video" RENAME TO "Video";
CREATE UNIQUE INDEX "Video_autopilotKey_key" ON "Video"("autopilotKey");
CREATE INDEX "Video_creatorChannelId_updatedAt_idx" ON "Video"("creatorChannelId", "updatedAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "ReuploadRoute_alias_key" ON "ReuploadRoute"("alias");

-- CreateIndex
CREATE UNIQUE INDEX "ReuploadRoute_discordChannelId_key" ON "ReuploadRoute"("discordChannelId");

-- CreateIndex
CREATE UNIQUE INDEX "ReuploadJob_dedupeKey_key" ON "ReuploadJob"("dedupeKey");

-- CreateIndex
CREATE UNIQUE INDEX "ReuploadJob_videoId_key" ON "ReuploadJob"("videoId");

-- CreateIndex
CREATE UNIQUE INDEX "ReuploadJob_interactionId_key" ON "ReuploadJob"("interactionId");

-- CreateIndex
CREATE INDEX "ReuploadJob_status_createdAt_idx" ON "ReuploadJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ReuploadJob_creatorChannelId_createdAt_idx" ON "ReuploadJob"("creatorChannelId", "createdAt");

