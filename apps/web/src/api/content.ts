import { http } from './http';
import type {
  Chapter,
  ChapterProgress,
  Course,
  CourseCategoryTreeNode,
  LearnedCourseOverview,
  ReviewBookItem,
  Sentence,
} from './types';

export async function getCourses() {
  const { data } = await http.get<Course[]>('/courses');
  return data;
}

export async function getCourse(id: number) {
  const { data } = await http.get<Course>(`/courses/${id}`);
  return data;
}

export async function getChapterSentences(chapterId: number) {
  const { data } = await http.get<Sentence[]>('/sentences', { params: { chapterId } });
  return data;
}

export async function getChapters(courseId: number) {
  const { data } = await http.get<Chapter[]>('/chapters', { params: { courseId } });
  return data;
}

export async function getCourseCategoryTree() {
  const { data } = await http.get<CourseCategoryTreeNode[]>('/course-categories/tree');
  return data;
}

export async function getLearnedCourses() {
  const { data } = await http.get<Course[]>('/me/learned-courses');
  return data;
}

export async function getLearnedCoursesOverview() {
  const { data } = await http.get<LearnedCourseOverview[]>('/me/learned-courses/overview');
  return data;
}

export async function addLearnedCourse(courseId: number) {
  const { data } = await http.post('/me/learned-courses', { courseId });
  return data;
}

export async function removeLearnedCourse(courseId: number) {
  const { data } = await http.delete(`/me/learned-courses/${courseId}`);
  return data;
}

export async function getMyChapterProgress(courseId?: number) {
  const { data } = await http.get<ChapterProgress[]>('/me/chapter-progress', {
    params: courseId ? { courseId } : undefined,
  });
  return data;
}

export async function reportChapterCompletion(
  chapterId: number,
  practiceMode: import('./types').PracticeMode,
  durationSeconds: number,
  currentSentenceIndex?: number,
  currentPracticeItemIndex?: number,
  segmented?: boolean,
) {
  const { data } = await http.post('/me/chapter-progress/complete', {
    chapterId,
    practiceMode,
    segmented,
    durationSeconds,
    currentSentenceIndex,
    currentPracticeItemIndex,
  });
  return data;
}

export async function touchChapterProgress(
  chapterId: number,
  practiceMode: import('./types').PracticeMode,
  durationSeconds: number,
  currentSentenceIndex?: number,
  currentPracticeItemIndex?: number,
  segmented?: boolean,
) {
  const { data } = await http.post('/me/chapter-progress/touch', {
    chapterId,
    practiceMode,
    segmented,
    durationSeconds,
    currentSentenceIndex,
    currentPracticeItemIndex,
  });
  return data;
}

export async function resetChapterProgress(
  chapterId: number,
  practiceMode: import('./types').PracticeMode,
  segmented?: boolean,
) {
  const { data } = await http.post('/me/chapter-progress/reset', { chapterId, practiceMode, segmented });
  return data;
}

export async function recordReviewSentence(sentenceId: number, wrongCount: number) {
  const { data } = await http.post('/me/review-book/record', { sentenceId, wrongCount });
  return data;
}

export async function getReviewBook() {
  const { data } = await http.get<ReviewBookItem[]>('/me/review-book');
  return data;
}
