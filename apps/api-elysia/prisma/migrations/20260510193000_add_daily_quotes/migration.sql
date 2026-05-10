CREATE TABLE "DailyQuote" (
  "id" SERIAL NOT NULL,
  "quoteDate" TIMESTAMP(3) NOT NULL,
  "englishText" TEXT NOT NULL,
  "chineseText" TEXT NOT NULL,
  "author" TEXT,
  "source" TEXT NOT NULL DEFAULT 'ai',
  "status" TEXT NOT NULL DEFAULT 'active',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DailyQuote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DailyQuote_quoteDate_key" ON "DailyQuote"("quoteDate");
CREATE INDEX "DailyQuote_status_quoteDate_idx" ON "DailyQuote"("status", "quoteDate");
