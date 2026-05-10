-- CreateTable
CREATE TABLE "UserDailyPracticeUsage" (
    "userId" INTEGER NOT NULL,
    "dayKey" TEXT NOT NULL,
    "practiceSeconds" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserDailyPracticeUsage_pkey" PRIMARY KEY ("userId","dayKey")
);

-- CreateIndex
CREATE INDEX "UserDailyPracticeUsage_dayKey_idx" ON "UserDailyPracticeUsage"("dayKey");

-- AddForeignKey
ALTER TABLE "UserDailyPracticeUsage" ADD CONSTRAINT "UserDailyPracticeUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
