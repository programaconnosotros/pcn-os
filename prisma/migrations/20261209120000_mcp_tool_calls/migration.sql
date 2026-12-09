-- CreateTable
CREATE TABLE "McpToolCall" (
    "id" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "error" TEXT,
    "durationMs" INTEGER NOT NULL,
    "args" JSONB,
    "userId" TEXT,
    "familyId" TEXT NOT NULL,
    "clientName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpToolCall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "McpToolCall_createdAt_idx" ON "McpToolCall"("createdAt");

-- CreateIndex
CREATE INDEX "McpToolCall_tool_createdAt_idx" ON "McpToolCall"("tool", "createdAt");

-- CreateIndex
CREATE INDEX "McpToolCall_userId_idx" ON "McpToolCall"("userId");

-- AddForeignKey
ALTER TABLE "McpToolCall" ADD CONSTRAINT "McpToolCall_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
