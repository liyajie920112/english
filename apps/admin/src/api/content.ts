import { http } from './http';
import type { Chapter, Course, CourseCategory, Sentence, User } from './types';

export const userApi = {
  list: async () => (await http.get<User[]>('/users')).data,
  create: async (payload: Partial<User>) => (await http.post('/users', payload)).data,
  update: async (id: number, payload: Partial<User>) => (await http.patch(`/users/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/users/${id}`)).data,
};

export const courseApi = {
  list: async () => (await http.get<Course[]>('/courses')).data,
  create: async (payload: Partial<Course>) => (await http.post('/courses', payload)).data,
  update: async (id: number, payload: Partial<Course>) => (await http.patch(`/courses/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/courses/${id}`)).data,
};

export const courseCategoryApi = {
  list: async () => (await http.get<CourseCategory[]>('/course-categories')).data,
  tree: async () => (await http.get<CourseCategory[]>('/course-categories/tree')).data,
  create: async (payload: Partial<CourseCategory>) => (await http.post('/course-categories', payload)).data,
  update: async (id: number, payload: Partial<CourseCategory>) => (await http.patch(`/course-categories/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/course-categories/${id}`)).data,
};

export const chapterApi = {
  list: async (courseId?: number) => (await http.get<Chapter[]>('/chapters', { params: { courseId } })).data,
  create: async (payload: Partial<Chapter>) => (await http.post('/chapters', payload)).data,
  update: async (id: number, payload: Partial<Chapter>) => (await http.patch(`/chapters/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/chapters/${id}`)).data,
};

export const sentenceApi = {
  list: async (chapterId?: number) => (await http.get<Sentence[]>('/sentences', { params: { chapterId } })).data,
  create: async (payload: Partial<Sentence>) => (await http.post('/sentences', payload)).data,
  update: async (id: number, payload: Partial<Sentence>) => (await http.patch(`/sentences/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/sentences/${id}`)).data,
};

export const aiApi = {
  generateWordMeta: async (englishText: string) =>
    (
      await http.post<{
        chineseText: string;
        analysis?: string;
        wordMeta: Array<{
          word: string;
          usPhonetic?: string;
          ukPhonetic?: string;
          pos?: string;
          tag?: string;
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
            | 'CARDINAL';
          meaning?: string;
        }>;
        learningUnits: Array<{
          id: string;
          stage: 'word' | 'phrase' | 'sentence';
          text: string;
          chineseText?: string;
          usPhonetic?: string;
          ukPhonetic?: string;
          order: number;
          source?: string;
          role?: string;
        }>;
        notice?: string;
      }>('/ai/word-meta', { englishText }, { timeout: 6 * 60 * 1000 })
    ).data,
  generateWordMetaBatch: async (
    items: Array<{
      key: string;
      englishText: string;
      chineseText?: string;
      analysis?: string;
      wordMeta?: Array<{
        word: string;
        usPhonetic?: string;
        ukPhonetic?: string;
        pos?: string;
        tag?: string;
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
          | 'CARDINAL';
        meaning?: string;
      }>;
      learningUnits?: Array<{
        id: string;
        stage: 'word' | 'phrase' | 'sentence';
        text: string;
        chineseText?: string;
        usPhonetic?: string;
        ukPhonetic?: string;
        order: number;
        source?: string;
        role?: string;
      }>;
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
            wordMeta: Array<{
              word: string;
              usPhonetic?: string;
              ukPhonetic?: string;
              pos?: string;
              tag?: string;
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
                | 'CARDINAL';
              meaning?: string;
            }>;
            learningUnits: Array<{
              id: string;
              stage: 'word' | 'phrase' | 'sentence';
              text: string;
              chineseText?: string;
              usPhonetic?: string;
              ukPhonetic?: string;
              order: number;
              source?: string;
              role?: string;
            }>;
            notice?: string;
            pipeline?: string;
          };
          error?: string;
          notice?: string;
          pipeline?: string;
        }>;
        summary: {
          total: number;
          success: number;
          failed: number;
        };
      }>('/ai/word-meta/batch', { items }, { timeout: 15 * 60 * 1000 })
    ).data,
  batchSplitLearningUnits: async (englishTexts: string[]) =>
    (
      await http.post<{
        items: Array<{
          englishText: string;
          learningUnits: Array<{
            id: string;
            stage: 'word' | 'phrase' | 'sentence';
            text: string;
            order: number;
          }>;
        }>;
        notice?: string;
      }>('/ai/learning-units/batch-split', { englishTexts })
    ).data,
  generateCourseCover: async (payload: {
    title: string;
    categoryName?: string;
    description?: string;
    prompt?: string;
    size?: string;
    quality?: 'standard' | 'hd';
    watermarkEnabled?: boolean;
    persistToStorage?: boolean;
  }) =>
    (
      await http.post<{
        model: string;
        imageUrl: string;
        prompt: string;
        persisted: boolean;
        coverKey?: string;
        coverUrl?: string;
        contentType?: string;
        size?: number;
        notice?: string;
      }>('/ai/course-cover', payload)
    ).data,
};

export const storageApi = {
  upload: async (file: File, folder = 'misc') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);
    return (
      await http.post<{
        key: string;
        url: string;
        contentType: string;
        size: number;
      }>('/storage/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    ).data;
  },
};
