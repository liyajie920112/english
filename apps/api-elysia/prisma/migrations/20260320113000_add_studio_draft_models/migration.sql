CREATE TABLE "StudioCourseDraft" (
  "id" SERIAL NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "coverKey" TEXT,
  "categoryId" INTEGER,
  "publishedCourseId" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "aiSource" TEXT,
  "aiGeneratedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StudioCourseDraft_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudioChapterDraft" (
  "id" SERIAL NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  "courseDraftId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StudioChapterDraft_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudioSentenceDraft" (
  "id" SERIAL NOT NULL,
  "englishText" TEXT NOT NULL,
  "chineseText" TEXT,
  "audioUrl" TEXT,
  "phonetics" JSONB,
  "keyPhrases" JSONB,
  "importSource" TEXT,
  "aiStatus" TEXT NOT NULL DEFAULT 'idle',
  "aiError" TEXT,
  "aiSource" TEXT,
  "aiGeneratedAt" TIMESTAMP(3),
  "order" INTEGER NOT NULL DEFAULT 0,
  "chapterDraftId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StudioSentenceDraft_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudioSentenceChunk" (
  "id" SERIAL NOT NULL,
  "sentenceDraftId" INTEGER NOT NULL,
  "text" TEXT NOT NULL,
  "meaning" TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StudioSentenceChunk_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudioKnowledgePoint" (
  "id" SERIAL NOT NULL,
  "sentenceDraftId" INTEGER NOT NULL,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "meta" JSONB,
  "order" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StudioKnowledgePoint_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudioStoryDraft" (
  "id" SERIAL NOT NULL,
  "chapterDraftId" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "englishContent" TEXT NOT NULL,
  "chineseContent" TEXT,
  "targetWords" JSONB,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "insertedAsSentences" BOOLEAN NOT NULL DEFAULT false,
  "aiSource" TEXT,
  "aiGeneratedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StudioStoryDraft_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StudioCourseDraft_categoryId_idx" ON "StudioCourseDraft"("categoryId");
CREATE INDEX "StudioCourseDraft_publishedCourseId_idx" ON "StudioCourseDraft"("publishedCourseId");
CREATE INDEX "StudioChapterDraft_courseDraftId_idx" ON "StudioChapterDraft"("courseDraftId");
CREATE INDEX "StudioSentenceDraft_chapterDraftId_idx" ON "StudioSentenceDraft"("chapterDraftId");
CREATE INDEX "StudioSentenceDraft_aiStatus_idx" ON "StudioSentenceDraft"("aiStatus");
CREATE INDEX "StudioSentenceChunk_sentenceDraftId_idx" ON "StudioSentenceChunk"("sentenceDraftId");
CREATE INDEX "StudioKnowledgePoint_sentenceDraftId_idx" ON "StudioKnowledgePoint"("sentenceDraftId");
CREATE INDEX "StudioStoryDraft_chapterDraftId_idx" ON "StudioStoryDraft"("chapterDraftId");
