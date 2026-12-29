-- CreateTable
CREATE TABLE "StatsPreset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "creatorChannelId" TEXT NOT NULL,
    "studio" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "settings" TEXT NOT NULL,
    CONSTRAINT "StatsPreset_creatorChannelId_fkey" FOREIGN KEY ("creatorChannelId") REFERENCES "CreatorChannel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "StatsPreset_creatorChannelId_studio_nameKey_key" ON "StatsPreset"("creatorChannelId", "studio", "nameKey");

