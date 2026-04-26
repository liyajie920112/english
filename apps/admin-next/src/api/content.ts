import { http } from './http';
import type { BatchSplitUnit, Chapter, Course, CourseCategory, GrammarUnit, LearningUnit, Sentence, SentenceWordMeta, User } from './types';

export const userApi = {
  list: async () => (await http.get<User[]>('/users')).data,
  create: async (payload: Partial<User>) => (await http.post<User>('/users', payload)).data,
  update: async (id: number, payload: Partial<User>) => (await http.patch<User>(`/users/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/users/${id}`)).data,
};

export const courseApi = {
  list: async () => (await http.get<Course[]>('/courses')).data,
  create: async (payload: Partial<Course>) => (await http.post<Course>('/courses', payload)).data,
  update: async (id: number, payload: Partial<Course>) => (await http.patch<Course>(`/courses/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/courses/${id}`)).data,
};

export const courseCategoryApi = {
  list: async () => (await http.get<CourseCategory[]>('/course-categories')).data,
  tree: async () => (await http.get<CourseCategory[]>('/course-categories/tree')).data,
  create: async (payload: Partial<CourseCategory>) => (await http.post<CourseCategory>('/course-categories', payload)).data,
  update: async (id: number, payload: Partial<CourseCategory>) =>
    (await http.patch<CourseCategory>(`/course-categories/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/course-categories/${id}`)).data,
};

export const chapterApi = {
  list: async (courseId?: number) => (await http.get<Chapter[]>('/chapters', { params: { courseId } })).data,
  create: async (payload: Partial<Chapter>) => (await http.post<Chapter>('/chapters', payload)).data,
  update: async (id: number, payload: Partial<Chapter>) => (await http.patch<Chapter>(`/chapters/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/chapters/${id}`)).data,
};

export const sentenceApi = {
  list: async (chapterId?: number) => (await http.get<Sentence[]>('/sentences', { params: { chapterId } })).data,
  create: async (payload: Partial<Sentence>) => (await http.post<Sentence>('/sentences', payload)).data,
  update: async (id: number, payload: Partial<Sentence>) => (await http.patch<Sentence>(`/sentences/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/sentences/${id}`)).data,
};

export const aiApi = {
  generateWordMeta: async (englishText: string) =>
    (
      await http.post<{
        chineseText: string;
        analysis?: string;
        wordMeta: SentenceWordMeta[];
        learningUnits: LearningUnit[];
        grammarUnits: GrammarUnit[];
        notice?: string;
      }>('/ai/word-meta', { englishText }, { timeout: 6 * 60 * 1000 })
    ).data,
  generateWordMetaBatch: async (
    items: Array<{
      key: string;
      englishText: string;
      chineseText?: string;
      analysis?: string;
      wordMeta?: SentenceWordMeta[];
      learningUnits?: LearningUnit[];
      grammarUnits?: GrammarUnit[];
    }>,
  ) =>
    (
      await http.post<{
        items: Array<{
          key: string;
          success: boolean;
          data?: {
            chineseText: string;
            analysis?: string;
            wordMeta: SentenceWordMeta[];
            learningUnits: LearningUnit[];
            grammarUnits: GrammarUnit[];
            notice?: string;
            pipeline?: string;
          };
          error?: string;
          notice?: string;
          pipeline?: string;
        }>;
        summary: { total: number; success: number; failed: number };
      }>('/ai/word-meta/batch', { items }, { timeout: 15 * 60 * 1000 })
    ).data,
  batchSplitLearningUnits: async (englishTexts: string[]) =>
    (
      await http.post<{
        items: Array<{
          englishText: string;
          splitUnits?: BatchSplitUnit[];
          learningUnits: LearningUnit[];
        }>;
        notice?: string;
      }>('/ai/learning-units/batch-split', { englishTexts }, { timeout: 6 * 60 * 1000 })
    ).data,
};
