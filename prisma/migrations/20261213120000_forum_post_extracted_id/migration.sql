-- AlterTable
ALTER TABLE "ForumPost" ADD COLUMN     "extractedId" TEXT,
ADD COLUMN     "extractedMember" TEXT,
ALTER COLUMN "authorId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "ForumPost_extractedId_key" ON "ForumPost"("extractedId");

-- CreateIndex
CREATE INDEX "ForumPost_extractedMember_idx" ON "ForumPost"("extractedMember");
