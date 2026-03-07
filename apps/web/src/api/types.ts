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

export interface Chapter {
  id: number;
  title: string;
  description?: string | null;
  order: number;
  courseId: number;
  sentences?: Sentence[];
}

export interface Course {
  id: number;
  title: string;
  description?: string | null;
  categoryId?: number | null;
  chapters?: Chapter[];
}

export interface CourseCategoryTreeNode {
  id: number;
  name: string;
  order: number;
  parentId?: number | null;
  children: CourseCategoryTreeNode[];
}
