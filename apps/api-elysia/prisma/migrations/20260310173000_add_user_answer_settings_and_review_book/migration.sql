ALTER TABLE "User"
ADD COLUMN "ignoreCase" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "autoShowAnswerAfter" INTEGER,
ADD COLUMN "autoAddReviewAfter" INTEGER;

CREATE TABLE "UserReviewSentence" (
  "userId" INTEGER NOT NULL,
  "sentenceId" INTEGER NOT NULL,
  "wrongCount" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UserReviewSentence_pkey" PRIMARY KEY ("userId","sentenceId")
);

CREATE INDEX "UserReviewSentence_sentenceId_idx" ON "UserReviewSentence"("sentenceId");

ALTER TABLE "UserReviewSentence"
ADD CONSTRAINT "UserReviewSentence_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserReviewSentence"
ADD CONSTRAINT "UserReviewSentence_sentenceId_fkey"
FOREIGN KEY ("sentenceId") REFERENCES "Sentence"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
