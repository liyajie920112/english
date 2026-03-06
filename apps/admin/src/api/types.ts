export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Course {
  id: number;
  title: string;
  description?: string | null;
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

export interface SentenceWordMeta {
  word: string;
  usPhonetic?: string | null;
  ukPhonetic?: string | null;
  pos?: string | null;
  meaning?: string | null;
}

export interface Sentence {
  id: number;
  englishText: string;
  chineseText?: string | null;
  audioUrl?: string | null;
  wordMeta?: SentenceWordMeta[] | null;
  order: number;
  chapterId: number;
}
