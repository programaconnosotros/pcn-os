-- AlterTable
ALTER TABLE "JobOffers" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "currency" TEXT,
ADD COLUMN     "imported" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "latamFriendly" TEXT,
ADD COLUMN     "salaryMax" INTEGER,
ADD COLUMN     "salaryMin" INTEGER,
ADD COLUMN     "sourceName" TEXT,
ADD COLUMN     "sourceUrl" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "JobOffers_sourceUrl_key" ON "JobOffers"("sourceUrl");
