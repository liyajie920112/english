CREATE TABLE IF NOT EXISTS "UserChapterProgress" (
  "userId" INTEGER NOT NULL,
  "chapterId" INTEGER NOT NULL,
  "completionCount" INTEGER NOT NULL DEFAULT 0,
  "totalPracticeSeconds" INTEGER NOT NULL DEFAULT 0,
  "lastPracticedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserChapterProgress_pkey" PRIMARY KEY ("userId", "chapterId")
);

CREATE INDEX IF NOT EXISTS "UserChapterProgress_chapterId_idx" ON "UserChapterProgress"("chapterId");
CREATE INDEX IF NOT EXISTS "UserChapterProgress_userId_lastPracticedAt_idx" ON "UserChapterProgress"("userId", "lastPracticedAt");
