export interface User {
  id: number;
  name: string;
  phone: string;
}

export interface AdminUser {
  id: number;
  name: string;
  phone: string;
  avatarUrl?: string | null;
}

export interface AdminAuthPayload {
  token: string;
  user: AdminUser;
}

export interface Course {
  id: number;
  title: string;
  description?: string | null;
  coverKey?: string | null;
  coverUrl?: string | null;
  categoryId?: number | null;
  category?: CourseCategory | null;
}

export interface CourseCategory {
  id: number;
  name: string;
  order: number;
  parentId?: number | null;
  children?: CourseCategory[];
  _count?: {
    courses?: number;
    children?: number;
  };
}

export interface Chapter {
  id: number;
  title: string;
  description?: string | null;
  order: number;
  courseId: number;
}

export type PracticeUnitType = 'sentence' | 'chunk' | 'combo_chunk' | 'phrase_word';

export interface PracticeUnit {
  type: PracticeUnitType;
  text: string;
  answerText: string;
  order: number;
  meta?: Record<string, unknown> | null;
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

export interface SentenceWordMeta {
  word: string;
  usPhonetic?: string | null;
  ukPhonetic?: string | null;
  pos?: string | null;
  posName?: string | null;
  tag?: string | null;
  tagName?: string | null;
  entType?:
    | 'PERSON'
    | 'ORG'
    | 'GPE'
    | 'LOC'
    | 'PRODUCT'
    | 'EVENT'
    | 'WORK_OF_ART'
    | 'LAW'
    | 'LANGUAGE'
    | 'DATE'
    | 'TIME'
    | 'PERCENT'
    | 'MONEY'
    | 'QUANTITY'
    | 'ORDINAL'
    | 'CARDINAL'
    | null;
  entTypeName?: string | null;
  meaning?: string | null;
}

export interface Sentence {
  id: number;
  englishText: string;
  chineseText?: string | null;
  audioUrl?: string | null;
  wordMeta?: SentenceWordMeta[] | null;
  learningUnits?: LearningUnit[] | null;
  practiceUnits?: PracticeUnit[] | null;
  order: number;
  chapterId: number;
}
