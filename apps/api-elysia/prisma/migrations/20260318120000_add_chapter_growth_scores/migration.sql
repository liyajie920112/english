ALTER TABLE "UserChapterProgress"
ADD COLUMN "growthScore" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "bestTranslateScore" INTEGER,
ADD COLUMN "bestDictationScore" INTEGER,
ADD COLUMN "lastTranslateScore" INTEGER,
ADD COLUMN "lastDictationScore" INTEGER;
