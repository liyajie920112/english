ALTER TABLE "Sentence"
ADD COLUMN "analysis" TEXT,
ADD COLUMN "learningFocus" JSONB,
ADD COLUMN "knowledgePoints" JSONB,
ADD COLUMN "learningUnits" JSONB,
ADD COLUMN "teachingNotes" JSONB;

ALTER TABLE "StudioSentenceDraft"
ADD COLUMN "analysis" TEXT,
ADD COLUMN "learningFocus" JSONB,
ADD COLUMN "teachingNotes" JSONB;
