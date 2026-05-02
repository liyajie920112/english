ALTER TABLE "UserChapterProgress"
ADD COLUMN "completedSentencesByTrack" JSONB NOT NULL DEFAULT '{}'::jsonb;
