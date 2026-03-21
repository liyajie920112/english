export interface AdminUser {
  id: number;
  name: string;
  email: string;
  avatarUrl?: string | null;
}

export interface AdminAuthPayload {
  token: string;
  user: AdminUser;
}

export interface CourseCategory {
  id: number;
  name: string;
  order: number;
  parentId?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Sentence {
  id: number;
  englishText: string;
  chineseText?: string | null;
  audioUrl?: string | null;
  wordMeta?: unknown;
  practiceUnits?: unknown;
  order: number;
  chapterId: number;
}

export interface Chapter {
  id: number;
  title: string;
  description?: string | null;
  order: number;
  courseId: number;
  sentences?: Sentence[];
  _count?: { sentences: number };
}

export interface Course {
  id: number;
  title: string;
  description?: string | null;
  coverKey?: string | null;
  coverUrl?: string | null;
  categoryId?: number | null;
  category?: CourseCategory | null;
  chapters?: Chapter[];
}

export interface StudioSentenceChunk {
  id?: number;
  text: string;
  meaning?: string;
  order: number;
}

export interface StudioKnowledgePoint {
  id?: number;
  type: string;
  title: string;
  content: string;
  meta?: Record<string, unknown>;
  order: number;
}

export type StudioAiStatus = 'idle' | 'success' | 'failed';

export interface StudioSentenceDraft {
  id: number;
  englishText: string;
  chineseText?: string | null;
  audioUrl?: string | null;
  phonetics?: { wordMeta: Array<Record<string, any>> } | null;
  keyPhrases?: Array<Record<string, unknown>> | null;
  importSource?: string | null;
  aiStatus: StudioAiStatus;
  aiError?: string | null;
  aiSource?: string | null;
  aiGeneratedAt?: string | null;
  order: number;
  chapterDraftId: number;
  createdAt?: string;
  updatedAt?: string;
  chunks: StudioSentenceChunk[];
  knowledgePoints: StudioKnowledgePoint[];
}

export interface StudioStoryDraft {
  id: number;
  chapterDraftId: number;
  title: string;
  englishContent: string;
  chineseContent?: string | null;
  targetWords?: string[] | null;
  status: string;
  insertedAsSentences: boolean;
  aiSource?: string | null;
  aiGeneratedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudioChapterDraft {
  id: number;
  title: string;
  description?: string | null;
  order: number;
  courseDraftId: number;
  createdAt?: string;
  updatedAt?: string;
  sentences: StudioSentenceDraft[];
  stories: StudioStoryDraft[];
}

export interface StudioCourseDraftStats {
  chapterCount: number;
  sentenceCount: number;
  storyCount: number;
}

export interface StudioCourseDraft {
  id: number;
  title: string;
  description?: string | null;
  coverKey?: string | null;
  coverUrl?: string | null;
  categoryId?: number | null;
  category?: CourseCategory | null;
  publishedCourseId?: number | null;
  status: string;
  aiSource?: string | null;
  aiGeneratedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  chapterCount?: number;
  sentenceCount?: number;
  storyCount?: number;
  stats?: StudioCourseDraftStats;
  chapters: StudioChapterDraft[];
}

export interface PublishPreview {
  draftCourseId: number;
  title: string;
  status: string;
  publishedCourseId?: number | null;
  publishedCourseTitle?: string | null;
  counts: {
    chapterCount: number;
    sentenceCount: number;
    storyCount: number;
  };
  chunkCoverage: {
    totalSentenceCount: number;
    withChunkCount: number;
    withoutChunkCount: number;
    coverageRatio: number;
  };
  diff: {
    currentChapterCount: number;
    currentSentenceCount: number;
    nextChapterCount: number;
    nextSentenceCount: number;
  };
  checklist: {
    missingChineseCount: number;
    missingChunkCount: number;
  };
}
