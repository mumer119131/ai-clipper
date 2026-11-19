-- CreateTable
CREATE TABLE "MetaAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pageId" TEXT NOT NULL,
    "pageName" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "instagramId" TEXT,
    "instagramUsername" TEXT,
    "connectedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "MetaConnectionGrant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pages" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "MetaReelPost" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clipId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "destinationId" TEXT NOT NULL,
    "destinationName" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "aiGenerated" BOOLEAN NOT NULL DEFAULT false,
    "renderVersion" TEXT,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "remoteId" TEXT,
    "uploadUrl" TEXT,
    "publishAttempted" BOOLEAN NOT NULL DEFAULT false,
    "publishedId" TEXT,
    "publishedUrl" TEXT,
    "progress" REAL NOT NULL DEFAULT 0,
    "error" TEXT,
    "scheduledAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextAttempt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "phaseStartedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MetaReelPost_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "Clip" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "MetaAccount_pageId_key" ON "MetaAccount"("pageId");

-- CreateIndex
CREATE UNIQUE INDEX "MetaAccount_instagramId_key" ON "MetaAccount"("instagramId");

-- CreateIndex
CREATE INDEX "MetaReelPost_status_nextAttempt_idx" ON "MetaReelPost"("status", "nextAttempt");

-- CreateIndex
CREATE UNIQUE INDEX "MetaReelPost_clipId_platform_key" ON "MetaReelPost"("clipId", "platform");

