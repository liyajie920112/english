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
  ReviewSourceType,
  ReviewTodayResponse,
  ReviewItemType,
  Sentence,
  SentenceFeedbackPayload,
  CourseRequestPayload,
  DailyQuote,
} from './types';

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
  const { data } = await http.get<Sentence[]>('/sentences', { params: { chapterPublicId } });
  return data;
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
) {
  const { data } = await http.post('/me/chapter-progress/complete', {
    chapterPublicId,
    practiceMode,
    segmented,
    totalPracticeSeconds,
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
) {
  const { data } = await http.post('/me/chapter-progress/touch', {
    chapterPublicId,
    practiceMode,
    segmented,
    totalPracticeSeconds,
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

export async function getReviewBook() {
  const { data } = await http.get<ReviewBookItem[]>('/me/review-book');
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

export async function archiveReviewBookItem(reviewItemId: number) {
  const { data } = await http.delete(`/me/review-book/items/${reviewItemId}`);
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
