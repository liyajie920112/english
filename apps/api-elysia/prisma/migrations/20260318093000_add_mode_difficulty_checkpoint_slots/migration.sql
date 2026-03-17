ALTER TABLE "UserChapterProgress"
ADD COLUMN "translateBeginnerPracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "translateIntermediatePracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "translateAdvancedPracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "dictationBeginnerPracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "dictationIntermediatePracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "dictationAdvancedPracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "listeningBeginnerPracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "listeningIntermediatePracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "listeningAdvancedPracticeItemIndex" INTEGER NOT NULL DEFAULT 0;
