ALTER TABLE "User"
ADD COLUMN "practiceDifficulty" TEXT NOT NULL DEFAULT 'advanced';

ALTER TABLE "Sentence"
ADD COLUMN "practiceUnits" JSONB;

ALTER TABLE "UserChapterProgress"
ADD COLUMN "currentPracticeItemIndex" INTEGER NOT NULL DEFAULT 0;
