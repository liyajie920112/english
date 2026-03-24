ALTER TABLE "User" DROP COLUMN IF EXISTS "practiceDifficulty";

ALTER TABLE "UserChapterProgress"
  ADD COLUMN IF NOT EXISTS "translatePracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "dictationPracticeItemIndex" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "listeningPracticeItemIndex" INTEGER NOT NULL DEFAULT 0;

UPDATE "UserChapterProgress"
SET
  "translatePracticeItemIndex" = GREATEST(
    COALESCE("translateBeginnerPracticeItemIndex", 0),
    COALESCE("translateIntermediatePracticeItemIndex", 0),
    COALESCE("translateAdvancedPracticeItemIndex", 0)
  ),
  "dictationPracticeItemIndex" = GREATEST(
    COALESCE("dictationBeginnerPracticeItemIndex", 0),
    COALESCE("dictationIntermediatePracticeItemIndex", 0),
    COALESCE("dictationAdvancedPracticeItemIndex", 0)
  ),
  "listeningPracticeItemIndex" = GREATEST(
    COALESCE("listeningBeginnerPracticeItemIndex", 0),
    COALESCE("listeningIntermediatePracticeItemIndex", 0),
    COALESCE("listeningAdvancedPracticeItemIndex", 0)
  );

ALTER TABLE "UserChapterProgress"
  DROP COLUMN IF EXISTS "beginnerPracticeItemIndex",
  DROP COLUMN IF EXISTS "intermediatePracticeItemIndex",
  DROP COLUMN IF EXISTS "advancedPracticeItemIndex",
  DROP COLUMN IF EXISTS "translateBeginnerPracticeItemIndex",
  DROP COLUMN IF EXISTS "translateIntermediatePracticeItemIndex",
  DROP COLUMN IF EXISTS "translateAdvancedPracticeItemIndex",
  DROP COLUMN IF EXISTS "dictationBeginnerPracticeItemIndex",
  DROP COLUMN IF EXISTS "dictationIntermediatePracticeItemIndex",
  DROP COLUMN IF EXISTS "dictationAdvancedPracticeItemIndex",
  DROP COLUMN IF EXISTS "listeningBeginnerPracticeItemIndex",
  DROP COLUMN IF EXISTS "listeningIntermediatePracticeItemIndex",
  DROP COLUMN IF EXISTS "listeningAdvancedPracticeItemIndex";
