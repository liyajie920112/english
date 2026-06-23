import { http } from './http';
import type {
  Chapter,
  ChapterProgress,
  Course,
  CourseCategoryTreeNode,
  LearnedCourseOverview,
  LearningStatsResponse,
  PaginatedResult,
  ReviewBookItem,
  ReviewBookPageResponse,
  ReviewPracticeResponse,
  ReviewSourceType,
  ReviewTodayResponse,
  ReviewItemType,
  Sentence,
  SentenceFeedbackPayload,
  SecureChapterKeyMaterial,
  SecureChapterPayloadMeta,
  SecureChapterSessionTicket,
  CourseRequestPayload,
  DailyQuote,
  PracticeQuotaStatus,
} from './types';
import { WEB_CRYPTO_ALGORITHM_AES_GCM } from '../config/crypto';

export async function getCoursePage(params?: { page?: number; pageSize?: number; keyword?: string; categoryPublicId?: string | null }) {
  const { data } = await http.get<PaginatedResult<Course>>('/courses', {
    params: {
      page: params?.page,
      pageSize: params?.pageSize,
      keyword: params?.keyword || undefined,
      categoryPublicId: params?.categoryPublicId || undefined,
    },
  });
  return data;
}

export async function getPublicCoursePage(params?: { page?: number; pageSize?: number }) {
  const { data } = await http.get<PaginatedResult<Course>>('/public/courses', {
    params: {
      page: params?.page,
      pageSize: params?.pageSize,
    },
  });
  return data;
}

export async function getCourses() {
  const firstPage = await getCoursePage({ page: 1, pageSize: 100 });
  if (firstPage.totalPages <= 1) return firstPage.items;

  const restPages = await Promise.all(
    Array.from({ length: firstPage.totalPages - 1 }, (_, index) =>
      getCoursePage({ page: index + 2, pageSize: firstPage.pageSize }),
    ),
  );
  return [firstPage, ...restPages].flatMap((item) => item.items);
}

export async function getCourse(coursePublicId: string) {
  const { data } = await http.get<Course>(`/courses/${coursePublicId}`);
  return data;
}

export async function getChapterSentences(chapterPublicId: string) {
  try {
    return await getChapterSentencesSecure(chapterPublicId);
  } catch {
    const { data } = await http.get<Sentence[]>('/sentences', { params: { chapterPublicId } });
    return data;
  }
}

function toUint8ArrayFromBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function splitCipherAndTag(cipherWithTag: Uint8Array) {
  if (cipherWithTag.length <= 16) throw new Error('密文长度不合法');
  const cipher = cipherWithTag.slice(0, cipherWithTag.length - 16);
  const tag = cipherWithTag.slice(cipherWithTag.length - 16);
  return { cipher, tag };
}

async function getChapterSentencesSecure(chapterPublicId: string) {
  const deviceIdKey = 'english.secure.device.v1';
  let deviceId = localStorage.getItem(deviceIdKey);
  if (!deviceId) {
    deviceId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(deviceIdKey, deviceId);
  }

  const session = await http
    .post<SecureChapterSessionTicket>('/me/chapter-secure-session', {
      chapterPublicId,
      deviceId,
    })
    .then((res) => res.data);

  const payload = await http
    .get<SecureChapterPayloadMeta>(`/chapters/${chapterPublicId}/secure-payload`)
    .then((res) => res.data);

  const keyMaterial = await http
    .post<SecureChapterKeyMaterial>(`/chapters/${chapterPublicId}/secure-key`, {
      ticket: session.ticket,
      nonce: session.nonce,
      deviceId,
    })
    .then((res) => res.data);

  const keyBytes = toUint8ArrayFromBase64(keyMaterial.keyBase64);
  const iv = toUint8ArrayFromBase64(keyMaterial.ivBase64);
  const aad = new TextEncoder().encode(keyMaterial.aad);
  const cipherWithTag = toUint8ArrayFromBase64(payload.ciphertextBase64);
  const { cipher, tag } = splitCipherAndTag(cipherWithTag);
  const encrypted = new Uint8Array(cipher.length + tag.length);
  encrypted.set(cipher);
  encrypted.set(tag, cipher.length);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    WEB_CRYPTO_ALGORITHM_AES_GCM,
    false,
    ['decrypt'],
  );
  const plainBuffer = await crypto.subtle.decrypt(
    {
      name: WEB_CRYPTO_ALGORITHM_AES_GCM,
      iv,
      additionalData: aad,
      tagLength: 128,
    },
    cryptoKey,
    encrypted,
  );
  const raw = new TextDecoder().decode(plainBuffer);
  const parsed = JSON.parse(raw) as { sentences?: Sentence[] };
  if (!Array.isArray(parsed.sentences)) throw new Error('章节密文数据结构错误');
  return parsed.sentences;
}

export async function getChapters(coursePublicId: string) {
  const { data } = await http.get<Chapter[]>('/chapters', { params: { coursePublicId } });
  return data;
}

export async function getCourseCategoryTree() {
  const { data } = await http.get<CourseCategoryTreeNode[]>('/course-categories/public-tree');
  return data;
}

export async function getLearnedCourses() {
  const { data } = await http.get<Course[]>('/me/learned-courses');
  return data;
}

export async function getLearnedCoursesOverview() {
  const first = await http
    .get<PaginatedResult<LearnedCourseOverview>>('/me/learned-courses/overview', { params: { page: 1, pageSize: 20 } })
    .then((res) => res.data);
  if (first.totalPages <= 1) return first.items;
  const rest = await Promise.all(
    Array.from({ length: first.totalPages - 1 }, (_, index) =>
      http
        .get<PaginatedResult<LearnedCourseOverview>>('/me/learned-courses/overview', {
          params: { page: index + 2, pageSize: first.pageSize || 20 },
        })
        .then((res) => res.data),
    ),
  );
  return [first, ...rest].flatMap((page) => page.items);
}

export async function getLearnedCoursesStats() {
  const { data } = await http.get<LearningStatsResponse>('/me/learned-courses/stats');
  return data;
}

export async function addLearnedCourse(coursePublicId: string) {
  const { data } = await http.post('/me/learned-courses', { coursePublicId });
  return data;
}

export async function removeLearnedCourse(coursePublicId: string) {
  const { data } = await http.delete(`/me/learned-courses/${coursePublicId}`);
  return data;
}

export async function getMyChapterProgress(coursePublicId?: string) {
  const { data } = await http.get<ChapterProgress[]>('/me/chapter-progress', {
    params: coursePublicId ? { coursePublicId } : undefined,
  });
  return data;
}

export async function reportChapterCompletion(
  chapterPublicId: string,
  practiceMode: import('./types').PracticeMode,
  totalPracticeSeconds: number,
  currentSentenceIndex?: number,
  currentPracticeItemIndex?: number,
  segmented?: boolean,
  completedSentencePublicIds?: string[],
  completedSentencePublicId?: string,
  durationSeconds?: number,
) {
  const { data } = await http.post('/me/chapter-progress/complete', {
    chapterPublicId,
    practiceMode,
    segmented,
    totalPracticeSeconds,
    durationSeconds,
    currentSentenceIndex,
    currentPracticeItemIndex,
    completedSentencePublicIds,
    completedSentencePublicId,
  });
  return data;
}

export async function touchChapterProgress(
  chapterPublicId: string,
  practiceMode: import('./types').PracticeMode,
  totalPracticeSeconds: number,
  currentSentenceIndex?: number,
  currentPracticeItemIndex?: number,
  segmented?: boolean,
  completedSentencePublicIds?: string[],
  completedSentencePublicId?: string,
  durationSeconds?: number,
) {
  const { data } = await http.post('/me/chapter-progress/touch', {
    chapterPublicId,
    practiceMode,
    segmented,
    totalPracticeSeconds,
    durationSeconds,
    currentSentenceIndex,
    currentPracticeItemIndex,
    completedSentencePublicIds,
    completedSentencePublicId,
  });
  return data;
}

export async function resetChapterProgress(
  chapterPublicId: string,
  practiceMode: import('./types').PracticeMode,
  segmented?: boolean,
) {
  const { data } = await http.post('/me/chapter-progress/reset', { chapterPublicId, practiceMode, segmented });
  return data;
}

export async function recordReviewSentence(sentencePublicId: string, wrongCount: number) {
  const { data } = await http.post('/me/review-book/record', { sentencePublicId, wrongCount });
  return data;
}

export async function recordReviewWord(word: string, meaning?: string | null, wrongCount?: number, sentencePublicId?: string) {
  const { data } = await http.post('/me/review-book/record-word', { word, meaning, wrongCount, sentencePublicId });
  return data;
}

export async function getReviewBook(params?: {
  page?: number;
  pageSize?: number;
  keyword?: string;
  category?: 'all' | 'wrong' | 'fav_sentence' | 'fav_word';
  coursePublicId?: string;
  dueToday?: boolean;
}) {
  const { data } = await http.get<ReviewBookPageResponse>('/me/review-book', {
    params: {
      page: params?.page,
      pageSize: params?.pageSize,
      keyword: params?.keyword || undefined,
      category: params?.category,
      coursePublicId: params?.coursePublicId,
      dueToday: params?.dueToday || undefined,
    },
  });
  return data;
}

export async function getTodayReviewBook(params?: { itemType?: ReviewItemType; sourceType?: ReviewSourceType }) {
  const { data } = await http.get<ReviewTodayResponse>('/me/review-book/today', {
    params: {
      itemType: params?.itemType,
      sourceType: params?.sourceType,
    },
  });
  return data;
}

export async function submitReviewBookItem(reviewItemId: number, result: 'pass' | 'fail') {
  const { data } = await http.post('/me/review-book/submit', { reviewItemId, result });
  return data;
}

export async function getReviewPractice() {
  const { data } = await http.get<ReviewPracticeResponse>('/me/review-book/practice');
  return data;
}

export async function submitReviewPracticeResults(
  planDayKey: string,
  results: Array<{ reviewItemId: number; result: 'pass' | 'fail' }>,
) {
  const { data } = await http.post('/me/review-book/practice/submit', { planDayKey, results });
  return data as { success: boolean; submittedCount: number; skippedCount: number };
}

export async function syncReviewPracticeTime(planDayKey: string, totalPracticeSeconds: number) {
  const { data } = await http.post('/me/review-book/practice/time', { planDayKey, totalPracticeSeconds });
  return data as { success: boolean; practiceSeconds: number; addedSeconds: number };
}

export async function archiveReviewBookItem(reviewItemId: number) {
  const { data } = await http.delete(`/me/review-book/items/${reviewItemId}`);
  return data;
}

export async function clearReviewBookItems(input: {
  keyword?: string;
  category: 'all' | 'wrong' | 'fav_sentence' | 'fav_word';
  coursePublicId?: string;
  dueToday: boolean;
}) {
  const { data } = await http.post<{ success: true; clearedCount: number }>('/me/review-book/clear', input);
  return data;
}

export async function submitCourseRequest(payload: CourseRequestPayload) {
  const { data } = await http.post<{ success: boolean }>('/course-requests', payload);
  return data;
}

export async function submitSentenceFeedback(payload: SentenceFeedbackPayload) {
  const { data } = await http.post<{ success: boolean }>('/sentence-feedback', payload);
  return data;
}

export async function getTodayDailyQuote() {
  const { data } = await http.get<DailyQuote>('/daily-quote/today');
  return data;
}

export async function getPracticeQuotaStatus() {
  const { data } = await http.get<PracticeQuotaStatus>('/me/practice-quota');
  return data;
}
