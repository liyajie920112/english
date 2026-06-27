export interface User {
  id: number;
  name: string;
  phone?: string | null;
  email?: string | null;
}

export interface AdminUser {
  id: number;
  name: string;
  phone?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
}

export interface AdminAuthPayload {
  token: string;
  user: AdminUser;
}

export interface CourseCategory {
  id: number;
  publicId?: string | null;
  code: string;
  name: string;
  order: number;
  parentId?: number | null;
  children?: CourseCategory[];
  _count?: {
    courses?: number;
    children?: number;
  };
}

export interface Course {
  id: number;
  publicId?: string | null;
  title: string;
  description?: string | null;
  coverKey?: string | null;
  coverUrl?: string | null;
  publishStatus?: number;
  categoryId?: number | null;
  category?: CourseCategory | null;
}

export interface Chapter {
  id: number;
  publicId?: string | null;
  title: string;
  description?: string | null;
  order: number;
  securePublishStatus?: number;
  courseId: number;
  sentenceCount?: number;
  _count?: {
    sentences?: number;
  };
}

export interface MergeChaptersResult {
  targetChapterId: number;
  targetChapterPublicId?: string | null;
  targetChapterTitle: string;
  sourceChapterIds: number[];
  sourceChapterTitles: string[];
  movedSentenceCount: number;
  deletedChapterCount: number;
}

export interface SentenceWordMeta {
  word: string;
  usPhonetic?: string | null;
  ukPhonetic?: string | null;
  pos?: string | null;
  tag?: string | null;
  entType?: string | null;
  meaning?: string | null;
}

export interface LearningUnit {
  id: string;
  stage: 'word' | 'phrase' | 'sentence';
  text: string;
  chineseText?: string | null;
  usPhonetic?: string | null;
  ukPhonetic?: string | null;
  order: number;
  source?: string | null;
  role?: string | null;
}

export type GrammarUnitRole =
  | 'subject'
  | 'predicate'
  | 'object'
  | 'predicative'
  | 'complement'
  | 'attributive'
  | 'adverbial'
  | 'appositive'
  | 'conjunction'
  | 'interjection'
  | 'omittedSubject'
  | 'fixedExpression'
  | 'clause'
  | 'other';

export interface GrammarUnit {
  id: string;
  role: GrammarUnitRole;
  text: string;
  chineseText?: string | null;
  explanation?: string | null;
  occurrence?: number | null;
  order: number;
}

export interface Sentence {
  id: number;
  publicId?: string | null;
  englishText: string;
  chineseText?: string | null;
  analysis?: string | null;
  audioUrl?: string | null;
  wordMeta?: SentenceWordMeta[] | null;
  learningUnits?: LearningUnit[] | null;
  grammarUnits?: GrammarUnit[] | null;
  order: number;
  chapterId: number;
}

export interface BatchSplitUnit {
  en: string;
  zh?: string;
  type: 'WORD' | 'NP' | 'VP' | 'PP' | 'ADJP' | 'ADVP' | 'CLAUSE' | 'SENTENCE';
  typeName: string;
}

export type TtsProviderType = 'edge' | 'kokoro' | 'tencent';

export interface TtsProviderOption {
  id: string;
  label: string;
  provider: TtsProviderType;
  baseUrl?: string;
  langCode?: string;
  defaultVoice?: string;
}

export interface TtsVoiceOption {
  value: string;
  label: string;
}

export type DailyQuoteSource = 'ai' | 'manual';
export type DailyQuoteStatus = 'active' | 'disabled';

export interface DailyQuote {
  id: number;
  quoteDate: string;
  englishText: string;
  chineseText: string;
  author?: string | null;
  source: DailyQuoteSource;
  status: DailyQuoteStatus;
  createdAt: string;
  updatedAt: string;
}

export type ReviewItemType = 'sentence' | 'word';
export type ReviewSourceType = 'wrong_sentence' | 'wrong_word' | 'fav_sentence' | 'fav_word';

export interface AdminReviewItem {
  id: number;
  userId: number;
  itemType: ReviewItemType;
  sourceType: ReviewSourceType;
  targetText: string;
  targetMeaning?: string | null;
  status: 'active' | 'archived';
  srsStep: number;
  nextReviewAt: string;
  lastReviewedAt?: string | null;
  reviewCount: number;
  passCount: number;
  failCount: number;
  updatedAt: string;
}

export interface CourseImportTaskStatus {
  taskId: string;
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'partial';
  fileName?: string | null;
  dryRun: boolean;
  conflictStrategy: 'overwrite' | 'skip';
  totalCourses: number;
  totalChapters: number;
  totalSentences: number;
  totalSecurePayloads: number;
  successCount: number;
  skippedCount: number;
  failedCount: number;
  summary?: unknown;
  failedItems?: Array<{ scope: string; publicId?: string; message: string }> | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type LegalDocType = 'terms' | 'privacy';
export type LegalDocStatus = 'draft' | 'published';

export interface LegalDocument {
  id: number;
  docType: LegalDocType;
  version: string;
  title: string;
  content: string;
  status: LegalDocStatus;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}
