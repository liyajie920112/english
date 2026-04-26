ALTER TABLE "UserChapterProgress"
  ADD COLUMN "currentLearningStep" TEXT NOT NULL DEFAULT 'perceive',
  ADD COLUMN "bestScore" INTEGER,
  ADD COLUMN "lastScore" INTEGER;
