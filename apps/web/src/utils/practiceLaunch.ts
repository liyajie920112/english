import type { PracticeMode } from '../api/types';

export type PracticeLaunchSource = 'mine' | 'plaza' | 'market';

export interface PracticeLaunchOptions {
  courseId?: number;
  source?: PracticeLaunchSource;
  start?: 'restart' | 'resume';
  mode?: PracticeMode;
  segmented?: boolean;
}

const storagePrefix = 'english.practice.launch.v1';

function storageKey(chapterId: number) {
  return `${storagePrefix}.${chapterId}`;
}

function normalizeMode(value: unknown): PracticeMode | undefined {
  return value === 'translate' || value === 'dictation' || value === 'listening' ? value : undefined;
}

function normalizeStart(value: unknown): PracticeLaunchOptions['start'] {
  return value === 'resume' || value === 'restart' ? value : undefined;
}

function normalizeSource(value: unknown): PracticeLaunchSource | undefined {
  return value === 'mine' || value === 'plaza' || value === 'market' ? value : undefined;
}

export function readPracticeLaunch(chapterId: number): PracticeLaunchOptions | null {
  if (typeof window === 'undefined' || !chapterId) return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey(chapterId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      courseId: Number(parsed.courseId) > 0 ? Number(parsed.courseId) : undefined,
      source: normalizeSource(parsed.source),
      start: normalizeStart(parsed.start),
      mode: normalizeMode(parsed.mode),
      segmented: parsed.segmented === true,
    };
  } catch {
    return null;
  }
}

export function readPracticeLaunchFromQuery(query: Record<string, unknown>): PracticeLaunchOptions {
  const courseId = Number(query.courseId || 0);
  return {
    courseId: Number.isFinite(courseId) && courseId > 0 ? courseId : undefined,
    source: normalizeSource(query.source),
    start: normalizeStart(query.start),
    mode: normalizeMode(query.mode),
    segmented: query.segmented === '1' || query.segmented === true,
  };
}

export function writePracticeLaunch(chapterId: number, options: PracticeLaunchOptions) {
  if (typeof window === 'undefined' || !chapterId) return;
  const payload: PracticeLaunchOptions = {
    courseId: options.courseId,
    source: options.source,
    start: options.start,
    mode: options.mode,
    segmented: options.segmented,
  };
  window.sessionStorage.setItem(storageKey(chapterId), JSON.stringify(payload));
}
