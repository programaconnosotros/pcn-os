-- AlterTable
ALTER TABLE "Event" ADD COLUMN "publishedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "announcedAt" TIMESTAMP(3);

-- Every event that existed was published when it was created, and the future ones were
-- announced to everyone right then.
UPDATE "Event" SET "publishedAt" = "createdAt";
UPDATE "Event" SET "announcedAt" = "createdAt" WHERE "date" > "createdAt";

-- CreateIndex
CREATE INDEX "Event_publishedAt_idx" ON "Event"("publishedAt");
