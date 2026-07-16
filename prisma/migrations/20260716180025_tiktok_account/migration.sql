-- AlterTable
ALTER TABLE "Clip" ADD COLUMN "tiktokPublishId" TEXT;
ALTER TABLE "Clip" ADD COLUMN "tiktokUrl" TEXT;

-- CreateTable
CREATE TABLE "TiktokAccount" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "refreshToken" TEXT NOT NULL,
    "openId" TEXT,
    "displayName" TEXT,
    "connectedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
