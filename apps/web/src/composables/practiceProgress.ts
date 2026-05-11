import type { ChapterProgress, PracticeMode, PracticeProgressTrackKey } from '../api/types';

export function progressTrackKeyFor(currentMode: PracticeMode, _segmented: boolean): PracticeProgressTrackKey {
  if (currentMode === 'translate') return 'translate';
  if (currentMode === 'dictation') return 'dictation';
  if (currentMode === 'puzzle') return 'puzzle';
  return 'listening';
}

export function modeCheckpointIndexFor(
  progress: ChapterProgress | null | undefined,
  currentMode: PracticeMode,
  segmented: boolean,
): number {
  if (!progress) return 0;
  if (currentMode === 'translate') {
    return segmented ? progress.translateSegmentedPracticeItemIndex : progress.translatePracticeItemIndex;
  }
  if (currentMode === 'dictation') {
    return segmented ? progress.dictationSegmentedPracticeItemIndex : progress.dictationPracticeItemIndex;
  }
  if (currentMode === 'puzzle') {
    return progress.puzzlePracticeItemIndex;
  }
  return progress.listeningPracticeItemIndex;
}
