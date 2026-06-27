import { http } from './http';
import type { AdminReviewItem, BatchSplitUnit, Chapter, Course, CourseCategory, CourseImportTaskStatus, DailyQuote, GrammarUnit, LearningUnit, LegalDocument, MergeChaptersResult, Sentence, SentenceWordMeta, TtsProviderOption, TtsProviderType, TtsVoiceOption, User } from './types';

export const userApi = {
  list: async () => (await http.get<User[]>('/users')).data,
  create: async (payload: Partial<User>) => (await http.post<User>('/users', payload)).data,
  update: async (id: number, payload: Partial<User>) => (await http.patch<User>(`/users/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/users/${id}`)).data,
};

export const courseApi = {
  list: async () => (await http.get<Course[]>('/admin/courses')).data,
  create: async (payload: Partial<Course>) => (await http.post<Course>('/admin/courses', payload)).data,
  update: async (id: number, payload: Partial<Course>) => (await http.patch<Course>(`/admin/courses/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/admin/courses/${id}`)).data,
};

export const storageApi = {
  upload: async (file: File, folder = 'misc', options?: { coursePublicId?: string | null }) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);
    if (options?.coursePublicId) {
      formData.append('coursePublicId', options.coursePublicId);
    }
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

export const courseCategoryApi = {
  list: async () => (await http.get<CourseCategory[]>('/course-categories')).data,
  tree: async () => (await http.get<CourseCategory[]>('/course-categories/tree')).data,
  create: async (payload: Partial<CourseCategory>) => (await http.post<CourseCategory>('/course-categories', payload)).data,
  update: async (id: number, payload: Partial<CourseCategory>) =>
    (await http.patch<CourseCategory>(`/course-categories/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/course-categories/${id}`)).data,
};

export const chapterApi = {
  list: async (courseId?: number) => (await http.get<Chapter[]>('/admin/chapters', { params: { courseId } })).data,
  create: async (payload: Partial<Chapter>) => (await http.post<Chapter>('/admin/chapters', payload)).data,
  update: async (id: number, payload: Partial<Chapter>) => (await http.patch<Chapter>(`/admin/chapters/${id}`, payload)).data,
  merge: async (payload: { targetChapterId: number; sourceChapterIds: number[] }) =>
    (await http.post<MergeChaptersResult>('/admin/chapters/merge', payload)).data,
  remove: async (id: number) => (await http.delete(`/admin/chapters/${id}`)).data,
  publishSecurePayload: async (chapterPublicId: string) =>
    (
      await http.post<{
        chapterPublicId: string;
        version: number;
        cosKey: string;
        payloadSize: number;
        contentHash: string;
        sentenceCount: number;
      }>(`/admin/chapters/${chapterPublicId}/secure-publish`)
    ).data,
};

export const sentenceApi = {
  list: async (chapterId?: number) => (await http.get<Sentence[]>('/admin/sentences', { params: { chapterId } })).data,
  create: async (payload: Partial<Sentence>) => (await http.post<Sentence>('/admin/sentences', payload)).data,
  update: async (id: number, payload: Partial<Sentence>) => (await http.patch<Sentence>(`/admin/sentences/${id}`, payload)).data,
  remove: async (id: number) => (await http.delete(`/admin/sentences/${id}`)).data,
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
  regenerateWordMetaByWord: async (word: string) =>
    (
      await http.post<SentenceWordMeta & { notice?: string; pipeline?: string }>('/ai/word-meta-by-word', { word }, { timeout: 6 * 60 * 1000 })
    ).data,
  prewarmTtsByChapter: async (
    chapterPublicId: string,
    includeLearningUnits = true,
    selectedItems?: Array<{ key: string; text: string }>,
    options?: {
      provider?: TtsProviderType;
      serviceBaseUrl?: string;
      voice?: string;
    },
  ) =>
    (
      await http.post<{
        chapterPublicId: string;
        chapterTitle: string;
        includeLearningUnits: boolean;
        provider: TtsProviderType;
        serviceBaseUrl?: string;
        voice: string;
        items: Array<{ key: string; text: string; success: boolean; error?: string }>;
        summary: {
          total: number;
          success: number;
          failed: number;
          durationMs: number;
        };
        failedDetails: Array<{ key: string; text: string; error: string }>;
      }>(
        '/ai/tts/prewarm',
        {
          chapterPublicId,
          includeLearningUnits,
          selectedItems,
          provider: options?.provider,
          serviceBaseUrl: options?.serviceBaseUrl,
          voice: options?.voice,
        },
        { timeout: 15 * 60 * 1000 },
      )
    ).data,
  getTtsProviders: async () =>
    (
      await http.get<{
        providers: TtsProviderOption[];
        defaultProvider: {
          provider: TtsProviderType;
          serviceBaseUrl?: string;
        };
      }>('/ai/tts/providers')
    ).data,
  getTtsVoices: async (params?: { provider?: TtsProviderType; serviceBaseUrl?: string }) =>
    (
      await http.get<{
        provider: TtsProviderType;
        serviceBaseUrl?: string;
        voices: TtsVoiceOption[];
      }>('/ai/tts/voices', { params })
    ).data,
  batchSplitLearningUnits: async (englishTexts: string[], scheme?: 'meaning-group' | 'skeleton-ladder') =>
    (
      await http.post<{
        items: Array<{
          englishText: string;
          splitUnits?: BatchSplitUnit[];
          learningUnits: LearningUnit[];
        }>;
        notice?: string;
      }>('/ai/learning-units/batch-split', { englishTexts, ...(scheme ? { scheme } : {}) }, { timeout: 6 * 60 * 1000 })
    ).data,
};

export const dailyQuoteApi = {
  list: async (params?: { from?: string; to?: string }) =>
    (await http.get<DailyQuote[]>('/admin/daily-quotes', { params })).data,
  create: async (payload: {
    quoteDate: string;
    englishText: string;
    chineseText: string;
    author?: string;
    source?: 'ai' | 'manual';
    status?: 'active' | 'disabled';
  }) => (await http.post<DailyQuote>('/admin/daily-quotes', payload)).data,
  update: async (
    id: number,
    payload: Partial<{
      quoteDate: string;
      englishText: string;
      chineseText: string;
      author?: string;
      source?: 'ai' | 'manual';
      status?: 'active' | 'disabled';
    }>,
  ) => (await http.patch<DailyQuote>(`/admin/daily-quotes/${id}`, payload)).data,
  bootstrap: async () =>
    (
      await http.post<{
        today: DailyQuote;
        tomorrow: DailyQuote;
        created: DailyQuote[];
      }>('/admin/daily-quotes/bootstrap')
    ).data,
  getToday: async () => (await http.get<DailyQuote>('/daily-quote/today')).data,
};

export const legalApi = {
  list: async (params?: { docType?: 'terms' | 'privacy'; status?: 'draft' | 'published' }) =>
    (await http.get<LegalDocument[]>('/admin/legal-documents', { params })).data,
  create: async (payload: {
    docType: 'terms' | 'privacy';
    version: string;
    title: string;
    content: string;
    status?: 'draft' | 'published';
  }) => (await http.post<LegalDocument>('/admin/legal-documents', payload)).data,
  update: async (
    id: number,
    payload: Partial<{
      version: string;
      title: string;
      content: string;
      status?: 'draft' | 'published';
    }>,
  ) => (await http.patch<LegalDocument>(`/admin/legal-documents/${id}`, payload)).data,
  publish: async (id: number) => (await http.post<LegalDocument>(`/admin/legal-documents/${id}/publish`)).data,
};

export const reviewBookApi = {
  listAdminItems: async (params?: { userId?: number; status?: 'active' | 'archived' }) =>
    (await http.get<AdminReviewItem[]>('/admin/review-book/items', { params })).data,
};

export const importApi = {
  uploadBundle: async (
    file: File,
    options?: { dryRun?: boolean; conflictStrategy?: 'overwrite' | 'skip' },
  ) => {
    const formData = new FormData();
    formData.append('file', file);
    return (
      await http.post<{ taskId: string; status: 'pending' | 'running' }>(
        '/admin/import/courses',
        formData,
        {
          params: {
            dryRun: options?.dryRun ? 'true' : 'false',
            conflictStrategy: options?.conflictStrategy || 'overwrite',
          },
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 5 * 60 * 1000,
        },
      )
    ).data;
  },
  getTaskStatus: async (taskId: string) =>
    (await http.get<CourseImportTaskStatus>(`/admin/import/courses/${taskId}`)).data,
  exportBundle: async (options?: { coursePublicIds?: string[]; includeSecurePayloads?: boolean }) => {
    const res = await http.get<Blob>('/admin/export/courses', {
      params: {
        coursePublicIds: options?.coursePublicIds?.join(',') || undefined,
        includeSecurePayloads: options?.includeSecurePayloads === false ? 'false' : 'true',
      },
      responseType: 'blob',
      timeout: 5 * 60 * 1000,
    });
    return res.data;
  },
};
