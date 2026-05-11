import { ref, type Ref } from 'vue';
import type { PracticeMode } from '../api/types';
import { readPracticeLaunch, readPracticeLaunchFromQuery, writePracticeLaunch, type PracticeLaunchOptions } from '../utils/practiceLaunch';

const lastPracticeModeStorageKey = 'english.practice.lastMode.v1';

export function readLastPracticeMode(chapterId: string): PracticeMode | undefined {
  if (typeof window === 'undefined' || !chapterId) return undefined;
  try {
    const raw = window.localStorage.getItem(lastPracticeModeStorageKey);
    if (!raw) return undefined;
    const map = JSON.parse(raw) as Record<string, unknown>;
    const mode = map[chapterId];
    return mode === 'translate' || mode === 'dictation' || mode === 'listening' || mode === 'puzzle' ? mode : undefined;
  } catch {
    return undefined;
  }
}

export function rememberLastPracticeMode(chapterId: string, mode: PracticeMode) {
  if (typeof window === 'undefined' || !chapterId) return;
  try {
    const raw = window.localStorage.getItem(lastPracticeModeStorageKey);
    const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    map[chapterId] = mode;
    window.localStorage.setItem(lastPracticeModeStorageKey, JSON.stringify(map));
  } catch {
    // ignore localStorage errors
  }
}

export function usePracticeLaunchState(chapterId: Ref<string>) {
  const practiceLaunch = ref<PracticeLaunchOptions>({});

  function syncFromStorage(routeQuery: Record<string, unknown>) {
    const stored = readPracticeLaunch(chapterId.value);
    const legacy = readPracticeLaunchFromQuery(routeQuery);
    const nextLaunch = stored || legacy;
    const fallbackMode = readLastPracticeMode(chapterId.value);
    practiceLaunch.value = {
      coursePublicId: nextLaunch.coursePublicId,
      source: nextLaunch.source,
      start: nextLaunch.start,
      mode: nextLaunch.mode ?? fallbackMode,
      segmented: nextLaunch.segmented,
    };
    if (!stored && Object.values(nextLaunch).some((value) => value !== undefined && value !== false)) {
      writePracticeLaunch(chapterId.value, practiceLaunch.value);
    }
  }

  function updateLaunchForChapter(chapter: string, overrides: PracticeLaunchOptions, fallback: PracticeLaunchOptions) {
    const nextLaunch: PracticeLaunchOptions = {
      coursePublicId: overrides.coursePublicId ?? fallback.coursePublicId,
      source: overrides.source ?? fallback.source,
      start: overrides.start,
      mode: overrides.mode ?? fallback.mode,
      segmented: overrides.segmented ?? fallback.segmented,
    };
    writePracticeLaunch(chapter, nextLaunch);
    if (chapter === chapterId.value) {
      practiceLaunch.value = nextLaunch;
    }
  }

  return {
    practiceLaunch,
    syncFromStorage,
    updateLaunchForChapter,
  };
}
