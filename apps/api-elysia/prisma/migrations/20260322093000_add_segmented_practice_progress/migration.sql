ALTER TABLE "UserChapterProgress"
  ADD COLUMN IF NOT EXISTS "translateSegmentedPracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "dictationSegmentedPracticeItemIndex" INTEGER NOT NULL DEFAULT 0;
