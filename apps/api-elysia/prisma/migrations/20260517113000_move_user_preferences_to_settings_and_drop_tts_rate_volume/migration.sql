ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "settings" JSONB NOT NULL DEFAULT '{}'::jsonb;

UPDATE "User"
SET "settings" = jsonb_strip_nulls(
  COALESCE("settings", '{}'::jsonb)
  || jsonb_build_object(
    'practice', jsonb_build_object(
      'ignoreCase', "ignoreCase",
      'ignorePersonNames', "ignorePersonNames",
      'autoShowAnswerAfter', "autoShowAnswerAfter",
      'autoAddReviewAfter', "autoAddReviewAfter"
    ),
    'pronunciation', jsonb_build_object(
      'ttsVoice', "ttsVoice"
    )
  )
);

ALTER TABLE "User"
  DROP COLUMN IF EXISTS "ttsRate",
  DROP COLUMN IF EXISTS "ttsVolume";
