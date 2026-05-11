import { computed, type ComputedRef, type Ref } from 'vue';
import type { ChapterProgress, PracticeMode, PracticeProgressTrackKey, Sentence } from '../api/types';
import { modeCheckpointIndexFor, progressTrackKeyFor } from './practiceProgress';

type PracticeItemLite = {
  sentencePublicId: string;
  stage: 'word' | 'phrase' | 'sentence';
};

type UsePracticeResumeProgressOptions = {
  chapterPublicId: ComputedRef<string>;
  practiceMode: ComputedRef<PracticeMode>;
  segmentedPracticeEnabled: ComputedRef<boolean>;
  sentences: Ref<Sentence[]>;
  practiceItems: ComputedRef<PracticeItemLite[]>;
  chapterProgress: Ref<ChapterProgress | null>;
  completedSentencePublicIds: Ref<Set<string>>;
  currentPracticeItem: ComputedRef<PracticeItemLite | null>;
  currentSourceSentenceIndex: ComputedRef<number>;
  practiceItemIndex: Ref<number>;
  showAnswer: Ref<boolean>;
  elapsedSeconds: Ref<number>;
};

export function usePracticeResumeProgress(options: UsePracticeResumeProgressOptions) {
  const currentProgressTrackKey = computed<PracticeProgressTrackKey>(() =>
    progressTrackKeyFor(options.practiceMode.value, options.segmentedPracticeEnabled.value),
  );

  const completedSentenceTotal = computed(() => {
    if (!options.sentences.value.length) return 0;
    const validSentenceIds = new Set(options.sentences.value.map((sentence) => sentence.publicId));
    return Array.from(options.completedSentencePublicIds.value).filter((sentencePublicId) => validSentenceIds.has(sentencePublicId)).length;
  });

  const firstUnfinishedSentenceIndex = computed(() => {
    const index = options.sentences.value.findIndex((sentence) => !options.completedSentencePublicIds.value.has(sentence.publicId));
    return index >= 0 ? index : 0;
  });

  const hasCompletedAllSentences = computed(
    () => options.sentences.value.length > 0 && completedSentenceTotal.value >= options.sentences.value.length,
  );

  const firstUnfinishedPracticeItemIndex = computed(() => {
    if (!options.practiceItems.value.length || !options.sentences.value.length) return 0;
    if (hasCompletedAllSentences.value) return 0;
    const sentencePublicId = options.sentences.value[firstUnfinishedSentenceIndex.value]?.publicId;
    if (!sentencePublicId) return 0;
    const index = options.practiceItems.value.findIndex((item) => item.sentencePublicId === sentencePublicId);
    return index >= 0 ? index : 0;
  });

  const modeCheckpointIndex = computed(() =>
    modeCheckpointIndexFor(options.chapterProgress.value, options.practiceMode.value, options.segmentedPracticeEnabled.value),
  );

  const resumePracticeItemIndex = computed(() => {
    if (!options.chapterProgress.value || !options.practiceItems.value.length) return 0;
    if (options.segmentedPracticeEnabled.value && (options.practiceMode.value === 'translate' || options.practiceMode.value === 'dictation')) {
      return firstUnfinishedPracticeItemIndex.value;
    }
    if (completedSentenceTotal.value > 0) return firstUnfinishedPracticeItemIndex.value;
    return Math.min(
      Math.max(modeCheckpointIndex.value, 0),
      options.practiceItems.value.length - 1,
    );
  });

  const canResumeFromCheckpoint = computed(() => {
    if (!options.chapterProgress.value) return false;
    if (!options.practiceItems.value.length) return false;
    if (completedSentenceTotal.value > 0) return true;
    const checkpointIndex = modeCheckpointIndex.value;
    return checkpointIndex > 0 && checkpointIndex < options.practiceItems.value.length;
  });

  function isSentenceCompletionPracticeItem(index: number) {
    const item = options.practiceItems.value[index];
    if (!item) return false;
    if (item.stage === 'sentence') return true;
    return !options.practiceItems.value.slice(index + 1).some((nextItem) => nextItem.sentencePublicId === item.sentencePublicId);
  }

  function markCurrentSentencePublicIdCompleted() {
    const sentencePublicId = options.currentPracticeItem.value?.sentencePublicId;
    if (!sentencePublicId || !isSentenceCompletionPracticeItem(options.practiceItemIndex.value)) return;
    if (options.completedSentencePublicIds.value.has(sentencePublicId)) return;
    const nextSet = new Set(options.completedSentencePublicIds.value);
    nextSet.add(sentencePublicId);
    options.completedSentencePublicIds.value = nextSet;
  }

  function syncCompletedSentencePublicIdsFromProgress() {
    const ids = options.chapterProgress.value?.completedSentencesByTrack?.[currentProgressTrackKey.value] || [];
    options.completedSentencePublicIds.value = new Set(ids);
  }

  function getCheckpointSnapshot() {
    if (!options.chapterPublicId.value) return null;
    const currentItem = options.currentPracticeItem.value;
    if (!currentItem) return null;

    const currentIndex = options.practiceItemIndex.value;
    const nextPracticeItemIndex =
      options.showAnswer.value && currentIndex < options.practiceItems.value.length - 1 ? currentIndex + 1 : currentIndex;
    const nextPracticeItem = options.practiceItems.value[nextPracticeItemIndex] || null;
    const nextSentenceIndex = nextPracticeItem
      ? Math.max(
          options.sentences.value.findIndex((sentence) => sentence.publicId === nextPracticeItem.sentencePublicId),
          0,
        )
      : options.currentSourceSentenceIndex.value;

    const checkpointKey = [
      options.chapterPublicId.value,
      options.practiceMode.value,
      options.segmentedPracticeEnabled.value ? 'segmented' : 'normal',
      nextSentenceIndex,
      nextPracticeItemIndex,
      Array.from(options.completedSentencePublicIds.value).sort().join(','),
    ].join(':');

    return {
      nextSentenceIndex,
      nextPracticeItemIndex,
      checkpointKey,
    };
  }

  return {
    currentProgressTrackKey,
    completedSentenceTotal,
    firstUnfinishedSentenceIndex,
    hasCompletedAllSentences,
    firstUnfinishedPracticeItemIndex,
    modeCheckpointIndex,
    resumePracticeItemIndex,
    canResumeFromCheckpoint,
    isSentenceCompletionPracticeItem,
    markCurrentSentencePublicIdCompleted,
    syncCompletedSentencePublicIdsFromProgress,
    getCheckpointSnapshot,
  };
}
