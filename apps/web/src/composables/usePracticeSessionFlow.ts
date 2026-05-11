import { nextTick, type ComputedRef, type Ref } from 'vue';
import { modeCheckpointIndexFor } from './practiceProgress';
import type { ChapterProgress, PracticeMode } from '../api/types';

type PracticeItemLite = {
  sentencePublicId: string;
  stage: 'word' | 'phrase' | 'sentence';
};

type UsePracticeSessionFlowOptions = {
  chapterPublicId: ComputedRef<string>;
  practiceMode: ComputedRef<PracticeMode>;
  segmentedPracticeEnabled: ComputedRef<boolean>;
  canUseSegmentedPractice: ComputedRef<boolean>;
  startMode: ComputedRef<'restart' | 'resume'>;
  readyPromptHasProgress: ComputedRef<boolean>;
  hasCompletedAllSentences: ComputedRef<boolean>;
  canResumeFromCheckpoint: ComputedRef<boolean>;
  resumePracticeItemIndex: ComputedRef<number>;
  audioUnlocked: Ref<boolean>;
  learningContentVisible: Ref<boolean>;
  modeSwitchPromptVisible: Ref<boolean>;
  pendingSwitchMode: Ref<PracticeMode | null>;
  resetPromptVisible: Ref<boolean>;
  answerPreviewVisible: Ref<boolean>;
  forcedRevealMistakes: Ref<boolean>;
  solvedCurrentSentence: Ref<boolean>;
  showAnswer: Ref<boolean>;
  practiceItemIndex: Ref<number>;
  completedSentencePublicIds: Ref<Set<string>>;
  chapterProgress: Ref<ChapterProgress | null>;
  currentProgressTrackKey: ComputedRef<string>;
  elapsedSeconds: Ref<number>;
  lastPersistedElapsedSecondsRef: Ref<number>;
  currentPracticeItem: ComputedRef<PracticeItemLite | null>;
  currentSentencePublicId: ComputedRef<string>;
  practiceItems: ComputedRef<PracticeItemLite[]>;
  isListeningMode: ComputedRef<boolean>;
  autoPlayCount: ComputedRef<number>;
  setPracticeSettings: (payload: { segmented: boolean }) => void;
  setChapterProgressIndexByMode: (mode: PracticeMode, index: number) => void;
  resetProgressByModeApi: (mode: PracticeMode) => Promise<void>;
  updatePracticeLaunchForChapter: (chapter: string, overrides: { start?: 'restart' | 'resume'; mode?: PracticeMode; segmented?: boolean }) => void;
  replacePracticeRoute: () => Promise<unknown>;
  resetForSentence: () => void;
  resetPractice: () => void;
  resetPracticeTimerForNewRound: () => void;
  syncInitialSentenceIndex: () => void;
  enterListeningModeItem: () => void;
  playSentence: (options?: { count?: number }) => Promise<void>;
  restoreTypingFocus: () => void;
};

export function usePracticeSessionFlow(options: UsePracticeSessionFlowOptions) {
  function closeLearningContent() {
    if (!options.audioUnlocked.value) {
      void startFromReadyPrompt(options.readyPromptHasProgress.value && !options.hasCompletedAllSentences.value ? 'resume' : options.startMode.value);
      return;
    }
    options.learningContentVisible.value = false;
    options.restoreTypingFocus();
  }

  function startPracticeAudio(mode: 'restart' | 'resume' = 'restart') {
    if (options.audioUnlocked.value) return;
    options.learningContentVisible.value = false;
    options.practiceItemIndex.value = mode === 'resume' && options.canResumeFromCheckpoint.value ? options.resumePracticeItemIndex.value : 0;
    options.resetForSentence();
    options.audioUnlocked.value = true;
    if (options.isListeningMode.value) {
      options.enterListeningModeItem();
    }
    void options.playSentence({ count: options.autoPlayCount.value });
  }

  async function startFromReadyPrompt(mode: 'restart' | 'resume') {
    const resolvedMode = options.hasCompletedAllSentences.value ? 'restart' : mode;
    if (resolvedMode === 'restart' && options.readyPromptHasProgress.value) {
      await options.resetProgressByModeApi(options.practiceMode.value);
      options.completedSentencePublicIds.value = new Set();
      if (options.chapterProgress.value) {
        options.chapterProgress.value.completedSentencesByTrack = {
          ...(options.chapterProgress.value.completedSentencesByTrack || {}),
          [options.currentProgressTrackKey.value]: [],
        };
        options.chapterProgress.value.currentSentenceIndex = 0;
        options.chapterProgress.value.currentPracticeItemIndex = 0;
        options.setChapterProgressIndexByMode(options.practiceMode.value, 0);
      }
      options.resetPracticeTimerForNewRound();
    }
    startPracticeAudio(resolvedMode);
  }

  function requestPracticeModeSwitch(nextMode: PracticeMode) {
    if (nextMode === options.practiceMode.value) {
      options.restoreTypingFocus();
      return;
    }
    options.pendingSwitchMode.value = nextMode;
    options.modeSwitchPromptVisible.value = true;
  }

  function closeModeSwitchPrompt() {
    options.modeSwitchPromptVisible.value = false;
    options.pendingSwitchMode.value = null;
    options.restoreTypingFocus();
  }

  async function confirmPracticeModeSwitch() {
    const nextMode = options.pendingSwitchMode.value;
    if (!nextMode) return;

    const nextSegmented = nextMode === 'listening' || nextMode === 'puzzle' ? false : options.segmentedPracticeEnabled.value;
    await options.resetProgressByModeApi(nextMode);
    if (options.chapterProgress.value) {
      options.setChapterProgressIndexByMode(nextMode, 0);
    }
    options.modeSwitchPromptVisible.value = false;
    options.pendingSwitchMode.value = null;
    options.learningContentVisible.value = false;
    options.updatePracticeLaunchForChapter(options.chapterPublicId.value, {
      start: 'restart',
      mode: nextMode,
      segmented: nextSegmented,
    });
    await options.replacePracticeRoute();
  }

  async function toggleSegmentedPractice(nextValue: boolean) {
    if (!options.canUseSegmentedPractice.value) return;
    const sentencePublicId = options.currentSentencePublicId.value;
    options.setPracticeSettings({ segmented: nextValue });
    options.learningContentVisible.value = false;
    const nextCheckpointIndex = modeCheckpointIndexFor(options.chapterProgress.value, options.practiceMode.value, nextValue);
    options.updatePracticeLaunchForChapter(options.chapterPublicId.value, {
      start: nextCheckpointIndex > 0 ? 'resume' : 'restart',
      segmented: nextValue,
    });
    await nextTick();

    if (!sentencePublicId || !options.practiceItems.value.length) {
      options.resetForSentence();
      if (options.audioUnlocked.value) {
        if (options.isListeningMode.value) options.enterListeningModeItem();
        void options.playSentence({ count: options.autoPlayCount.value });
      }
      return;
    }

    let nextIndex = options.practiceItems.value.findIndex((item) => item.sentencePublicId === sentencePublicId);
    if (nextIndex < 0) nextIndex = 0;

    if (!nextValue) {
      const sentenceIndex = options.practiceItems.value.findIndex(
        (item) => item.sentencePublicId === sentencePublicId && item.stage === 'sentence',
      );
      if (sentenceIndex >= 0) nextIndex = sentenceIndex;
    }

    options.showAnswer.value = false;
    options.forcedRevealMistakes.value = false;
    options.answerPreviewVisible.value = false;
    options.solvedCurrentSentence.value = false;
    options.practiceItemIndex.value = nextIndex;
    options.resetForSentence();
    if (options.audioUnlocked.value) {
      if (options.isListeningMode.value) options.enterListeningModeItem();
      void options.playSentence({ count: options.autoPlayCount.value });
    }
  }

  function handleSegmentedToggleChange(event: Event) {
    const target = event.target as HTMLInputElement | null;
    void toggleSegmentedPractice(Boolean(target?.checked));
  }

  async function confirmResetProgress() {
    await options.resetProgressByModeApi(options.practiceMode.value);
    options.completedSentencePublicIds.value = new Set();
    if (options.chapterProgress.value) {
      options.chapterProgress.value.completedSentencesByTrack = {
        ...(options.chapterProgress.value.completedSentencesByTrack || {}),
        [options.currentProgressTrackKey.value]: [],
      };
      options.chapterProgress.value.totalPracticeSeconds = 0;
      options.setChapterProgressIndexByMode(options.practiceMode.value, 0);
    }

    options.resetPromptVisible.value = false;
    options.learningContentVisible.value = false;
    options.resetPractice();
    options.elapsedSeconds.value = 0;
    options.lastPersistedElapsedSecondsRef.value = 0;
    options.syncInitialSentenceIndex();
    options.resetForSentence();
    options.updatePracticeLaunchForChapter(options.chapterPublicId.value, { start: 'restart' });
    await options.replacePracticeRoute();
  }

  return {
    closeLearningContent,
    startFromReadyPrompt,
    requestPracticeModeSwitch,
    closeModeSwitchPrompt,
    confirmPracticeModeSwitch,
    toggleSegmentedPractice,
    handleSegmentedToggleChange,
    confirmResetProgress,
  };
}
