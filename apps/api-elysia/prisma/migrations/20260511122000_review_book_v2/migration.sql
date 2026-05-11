CREATE TABLE "UserReviewItem" (
  "id" SERIAL NOT NULL,
  "userId" INTEGER NOT NULL,
  "sentenceId" INTEGER,
  "itemType" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL,
  "targetText" TEXT NOT NULL,
  "targetMeaning" TEXT,
  "status" TEXT NOT NULL DEFAULT 'active',
  "srsStep" INTEGER NOT NULL DEFAULT 0,
  "nextReviewAt" TIMESTAMP(3) NOT NULL,
  "lastReviewedAt" TIMESTAMP(3),
  "reviewCount" INTEGER NOT NULL DEFAULT 0,
  "passCount" INTEGER NOT NULL DEFAULT 0,
  "failCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserReviewItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserReviewDailyPlan" (
  "id" SERIAL NOT NULL,
  "userId" INTEGER NOT NULL,
  "dayKey" TEXT NOT NULL,
  "itemIds" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserReviewDailyPlan_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "UserReviewItem_userId_nextReviewAt_idx" ON "UserReviewItem"("userId", "nextReviewAt");
CREATE INDEX "UserReviewItem_userId_itemType_sourceType_idx" ON "UserReviewItem"("userId", "itemType", "sourceType");
CREATE INDEX "UserReviewItem_sentenceId_idx" ON "UserReviewItem"("sentenceId");
CREATE UNIQUE INDEX "UserReviewDailyPlan_userId_dayKey_key" ON "UserReviewDailyPlan"("userId", "dayKey");
CREATE INDEX "UserReviewDailyPlan_dayKey_idx" ON "UserReviewDailyPlan"("dayKey");

ALTER TABLE "UserReviewItem"
ADD CONSTRAINT "UserReviewItem_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserReviewItem"
ADD CONSTRAINT "UserReviewItem_sentenceId_fkey"
FOREIGN KEY ("sentenceId") REFERENCES "Sentence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserReviewDailyPlan"
ADD CONSTRAINT "UserReviewDailyPlan_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
