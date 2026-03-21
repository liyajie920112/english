import { http } from './http';
import type {
  Course,
  CourseCategory,
  PublishPreview,
  StudioChapterDraft,
  StudioCourseDraft,
  StudioKnowledgePoint,
  StudioSentenceChunk,
  StudioSentenceDraft,
  StudioStoryDraft,
} from './types';

export const catalogApi = {
  listCourses: async () => (await http.get<Course[]>('/courses')).data,
  listCategories: async () => (await http.get<CourseCategory[]>('/course-categories')).data,
};

export const studioApi = {
  listCourseDrafts: async () => (await http.get<StudioCourseDraft[]>('/studio/drafts/courses')).data,
  getCourseDraft: async (id: number) => (await http.get<StudioCourseDraft>(`/studio/drafts/courses/${id}`)).data,
  createCourseDraft: async (payload: Partial<StudioCourseDraft>) => (await http.post<StudioCourseDraft>('/studio/drafts/courses', payload)).data,
  cloneCourseDraft: async (courseId: number) => (await http.post<StudioCourseDraft>(`/studio/drafts/courses/from-course/${courseId}`)).data,
  updateCourseDraft: async (id: number, payload: Partial<StudioCourseDraft>) => (await http.patch<StudioCourseDraft>(`/studio/drafts/courses/${id}`, payload)).data,
  removeCourseDraft: async (id: number) => (await http.delete<{ success: boolean }>(`/studio/drafts/courses/${id}`)).data,

  createChapterDraft: async (payload: Partial<StudioChapterDraft>) => (await http.post<StudioChapterDraft>('/studio/drafts/chapters', payload)).data,
  updateChapterDraft: async (id: number, payload: Partial<StudioChapterDraft>) => (await http.patch<StudioChapterDraft>(`/studio/drafts/chapters/${id}`, payload)).data,
  removeChapterDraft: async (id: number) => (await http.delete<{ success: boolean }>(`/studio/drafts/chapters/${id}`)).data,

  createSentenceDraft: async (payload: Partial<StudioSentenceDraft>) => (await http.post<StudioSentenceDraft>('/studio/drafts/sentences', payload)).data,
  updateSentenceDraft: async (id: number, payload: Partial<StudioSentenceDraft>) => (await http.patch<StudioSentenceDraft>(`/studio/drafts/sentences/${id}`, payload)).data,
  removeSentenceDraft: async (id: number) => (await http.delete<{ success: boolean }>(`/studio/drafts/sentences/${id}`)).data,

  createStoryDraft: async (payload: Partial<StudioStoryDraft>) => (await http.post<StudioStoryDraft>('/studio/drafts/stories', payload)).data,
  updateStoryDraft: async (id: number, payload: Partial<StudioStoryDraft>) => (await http.patch<StudioStoryDraft>(`/studio/drafts/stories/${id}`, payload)).data,
  removeStoryDraft: async (id: number) => (await http.delete<{ success: boolean }>(`/studio/drafts/stories/${id}`)).data,

  previewPublish: async (id: number) => (await http.get<PublishPreview>(`/studio/publish/${id}/preview`)).data,
  publishDraft: async (id: number) => (await http.post<{ success: boolean; courseId: number; courseTitle: string }>(`/studio/publish/${id}`)).data,

  importFormat: async (chapterDraftId: number, text: string) =>
    (await http.post<{ importedCount: number; sentences: StudioSentenceDraft[] }>('/studio/ai/import-format', { chapterDraftId, text })).data,
  generateChunks: async (englishText: string) =>
    (await http.post<{ chunks: StudioSentenceChunk[] }>('/studio/ai/sentence-chunks', { englishText })).data,
  generateKnowledgePoints: async (englishText: string, chineseText?: string) =>
    (await http.post<{ knowledgePoints: StudioKnowledgePoint[] }>('/studio/ai/knowledge-points', { englishText, chineseText })).data,
  generateLanguageInfo: async (englishText: string) =>
    (
      await http.post<{
        chineseText: string;
        phonetics: { wordMeta: Array<Record<string, any>> };
        keyPhrases: Array<Record<string, unknown>>;
        chunks: StudioSentenceChunk[];
        knowledgePoints: StudioKnowledgePoint[];
      }>('/studio/ai/language-info', { englishText })
    ).data,
  generateStory: async (chapterDraftId: number, targetWords: string[], title?: string) =>
    (await http.post<StudioStoryDraft>('/studio/ai/story', { chapterDraftId, targetWords, title })).data,
};
