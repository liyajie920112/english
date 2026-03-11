ALTER TABLE "UserChapterProgress"
ADD COLUMN "beginnerPracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "intermediatePracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "advancedPracticeItemIndex" INTEGER NOT NULL DEFAULT 0;
