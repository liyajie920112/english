-- CreateTable
CREATE TABLE "ChapterSecurePayload" (
  "id" SERIAL NOT NULL,
  "chapterId" INTEGER NOT NULL,
  "version" INTEGER NOT NULL,
  "cosKey" TEXT NOT NULL,
  "iv" TEXT NOT NULL,
  "aad" TEXT NOT NULL,
  "wrappedDek" TEXT NOT NULL,
  "contentHash" TEXT NOT NULL,
  "payloadSize" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ChapterSecurePayload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChapterSecurePayload_chapterId_version_key" ON "ChapterSecurePayload"("chapterId", "version");

-- CreateIndex
CREATE INDEX "ChapterSecurePayload_chapterId_status_createdAt_idx" ON "ChapterSecurePayload"("chapterId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "ChapterSecurePayload"
ADD CONSTRAINT "ChapterSecurePayload_chapterId_fkey"
FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
