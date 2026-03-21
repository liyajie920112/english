import { courseIdParamSchema, idParamSchema, z } from '@english/schemas';

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== 'string') return value;
      const trimmed = value.trim();
      return trimmed === '' ? undefined : trimmed;
    },
    z.string().max(max).optional(),
  );

const optionalNullableInt = z.preprocess(
  (value) => {
    if (value === '' || value === undefined) return undefined;
    if (value === null) return null;
    return Number(value);
  },
  z.number().int().positive().nullable().optional(),
);

const nonNegativeInt = z.coerce.number().int().min(0);

export const studioChunkSchema = z.object({
  id: z.number().int().positive().optional(),
  text: z.string().trim().min(1).max(500),
  meaning: optionalTrimmed(500),
  order: nonNegativeInt.default(0),
});

export const studioKnowledgePointSchema = z.object({
  id: z.number().int().positive().optional(),
  type: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(4000),
  meta: z.record(z.string(), z.unknown()).optional(),
  order: nonNegativeInt.default(0),
});

export const studioPhoneticsSchema = z.object({
  wordMeta: z.array(z.record(z.string(), z.unknown())).default([]),
});

export const studioKeyPhraseSchema = z.record(z.string(), z.unknown());

export const createStudioCourseDraftSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: optionalTrimmed(2000),
  coverKey: optionalTrimmed(500),
  categoryId: optionalNullableInt,
  publishedCourseId: optionalNullableInt,
});

export const updateStudioCourseDraftSchema = createStudioCourseDraftSchema.partial();

export const createStudioChapterDraftSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: optionalTrimmed(2000),
  order: nonNegativeInt.default(0),
  courseDraftId: z.coerce.number().int().positive(),
});

export const updateStudioChapterDraftSchema = createStudioChapterDraftSchema.omit({ courseDraftId: true }).partial();

export const createStudioSentenceDraftSchema = z.object({
  englishText: z.string().trim().min(1).max(500),
  chineseText: optionalTrimmed(1000),
  audioUrl: optionalTrimmed(500),
  phonetics: studioPhoneticsSchema.optional(),
  keyPhrases: z.array(studioKeyPhraseSchema).optional(),
  chunks: z.array(studioChunkSchema).optional(),
  knowledgePoints: z.array(studioKnowledgePointSchema).optional(),
  aiStatus: z.enum(['idle', 'success', 'failed']).optional(),
  aiError: optionalTrimmed(2000),
  order: nonNegativeInt.default(0),
  chapterDraftId: z.coerce.number().int().positive(),
});

export const updateStudioSentenceDraftSchema = createStudioSentenceDraftSchema.omit({ chapterDraftId: true }).partial();

export const createStudioStoryDraftSchema = z.object({
  chapterDraftId: z.coerce.number().int().positive(),
  title: z.string().trim().min(1).max(200),
  englishContent: z.string().trim().min(1).max(12000),
  chineseContent: optionalTrimmed(12000),
  targetWords: z.array(z.string().trim().min(1).max(100)).optional(),
  status: z.string().trim().min(1).max(50).optional(),
  insertedAsSentences: z.boolean().optional(),
});

export const updateStudioStoryDraftSchema = createStudioStoryDraftSchema.omit({ chapterDraftId: true }).partial();

export const studioImportFormatBodySchema = z.object({
  chapterDraftId: z.coerce.number().int().positive(),
  text: z.string().trim().min(1).max(50000),
});

export const studioSentenceChunksBodySchema = z.object({
  englishText: z.string().trim().min(1).max(500),
});

export const studioKnowledgePointsBodySchema = z.object({
  englishText: z.string().trim().min(1).max(500),
  chineseText: optionalTrimmed(1000),
});

export const studioLanguageInfoBodySchema = z.object({
  englishText: z.string().trim().min(1).max(500),
});

export const studioStoryBodySchema = z.object({
  chapterDraftId: z.coerce.number().int().positive(),
  targetWords: z.array(z.string().trim().min(1).max(100)).min(1),
  title: optionalTrimmed(200),
});

export type CourseIdParam = z.infer<typeof courseIdParamSchema>;
export type IdParam = z.infer<typeof idParamSchema>;
export type CreateStudioCourseDraftInput = z.infer<typeof createStudioCourseDraftSchema>;
export type UpdateStudioCourseDraftInput = z.infer<typeof updateStudioCourseDraftSchema>;
export type CreateStudioChapterDraftInput = z.infer<typeof createStudioChapterDraftSchema>;
export type UpdateStudioChapterDraftInput = z.infer<typeof updateStudioChapterDraftSchema>;
export type CreateStudioSentenceDraftInput = z.infer<typeof createStudioSentenceDraftSchema>;
export type UpdateStudioSentenceDraftInput = z.infer<typeof updateStudioSentenceDraftSchema>;
export type CreateStudioStoryDraftInput = z.infer<typeof createStudioStoryDraftSchema>;
export type UpdateStudioStoryDraftInput = z.infer<typeof updateStudioStoryDraftSchema>;
export type StudioImportFormatBody = z.infer<typeof studioImportFormatBodySchema>;
export type StudioSentenceChunksBody = z.infer<typeof studioSentenceChunksBodySchema>;
export type StudioKnowledgePointsBody = z.infer<typeof studioKnowledgePointsBodySchema>;
export type StudioLanguageInfoBody = z.infer<typeof studioLanguageInfoBodySchema>;
export type StudioStoryBody = z.infer<typeof studioStoryBodySchema>;
