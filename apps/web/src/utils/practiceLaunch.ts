import type { PracticeMode } from '../api/types';

export type PracticeLaunchSource = 'mine' | 'plaza' | 'market';

export interface PracticeLaunchOptions {
  coursePublicId?: string;
  source?: PracticeLaunchSource;
  start?: 'restart' | 'resume';
  mode?: PracticeMode;
  segmented?: boolean;
}

const storagePrefix = 'english.practice.launch.v1';

function storageKey(chapterPublicId: string) {
  return `${storagePrefix}.${chapterPublicId}`;
}

function normalizeMode(value: unknown): PracticeMode | undefined {
  return value === 'translate' || value === 'dictation' || value === 'listening' || value === 'puzzle'
    ? value
    : undefined;
}

function normalizeStart(value: unknown): PracticeLaunchOptions['start'] {
  return value === 'resume' || value === 'restart' ? value : undefined;
}

function normalizeSource(value: unknown): PracticeLaunchSource | undefined {
  return value === 'mine' || value === 'plaza' || value === 'market' ? value : undefined;
}

export function readPracticeLaunch(chapterPublicId: string): PracticeLaunchOptions | null {
  if (typeof window === 'undefined' || !chapterPublicId) return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey(chapterPublicId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      coursePublicId: typeof parsed.coursePublicId === 'string' ? parsed.coursePublicId : undefined,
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
  return {
    coursePublicId: typeof query.coursePublicId === 'string' ? query.coursePublicId : undefined,
    source: normalizeSource(query.source),
    start: normalizeStart(query.start),
    mode: normalizeMode(query.mode),
    segmented: query.segmented === '1' || query.segmented === true,
  };
}

export function writePracticeLaunch(chapterPublicId: string, options: PracticeLaunchOptions) {
  if (typeof window === 'undefined' || !chapterPublicId) return;
  const payload: PracticeLaunchOptions = {
    coursePublicId: options.coursePublicId,
    source: options.source,
    start: options.start,
    mode: options.mode,
    segmented: options.segmented,
  };
  window.sessionStorage.setItem(storageKey(chapterPublicId), JSON.stringify(payload));
}
