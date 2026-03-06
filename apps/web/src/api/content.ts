import { http } from './http';
import type { Chapter, Course, Sentence } from './types';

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
