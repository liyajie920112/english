import type { ComputedRef, Ref } from 'vue';

type RowRefLike = {
  focusWord: (index: number) => void;
  focusWordWithOptions: (index: number, options: { select?: boolean; toEnd?: boolean }) => void;
};

type PracticeItemLite = {
  sentencePublicId: string;
  stage: 'word' | 'phrase' | 'sentence';
};

type UsePracticeInputFlowOptions = {
  showAnswer: Ref<boolean>;
  summaryVisible: Ref<boolean>;
  practiceItemIndex: Ref<number>;
  practiceItems: ComputedRef<PracticeItemLite[]>;
  solvedCurrentSentence: Ref<boolean>;
  skippedCount: Ref<number>;
  currentStreak: Ref<number>;
  wrongWordIndexes: Ref<number[]>;
  correctWordIndexes: Ref<number[]>;
  inputWords: Ref<string[]>;
  activeWordIndex: Ref<number>;
  words: ComputedRef<string[]>;
  rowRef: Ref<RowRefLike | null>;
  playKeyTapFx: () => void;
  checkWord: (index: number) => void;
  onAfterNextSentence?: () => void;
  onBeforeSummaryOpen?: () => Promise<void> | void;
  onSummaryOpened?: () => void;
  findNextEditableWordIndex: (startIndex: number, direction: 'prev' | 'next') => number;
};

export function usePracticeInputFlow(options: UsePracticeInputFlowOptions) {
  function nextSentence() {
    if (options.summaryVisible.value) return;
    if (options.showAnswer.value && options.practiceItemIndex.value === options.practiceItems.value.length - 1 && options.practiceItems.value.length > 0) {
      void Promise.resolve(options.onBeforeSummaryOpen?.()).finally(() => {
        options.summaryVisible.value = true;
        options.onSummaryOpened?.();
      });
      return;
    }
    if (options.practiceItemIndex.value < options.practiceItems.value.length - 1) {
      options.onAfterNextSentence?.();
      if (!options.solvedCurrentSentence.value) {
        options.skippedCount.value += 1;
        options.currentStreak.value = 0;
      }
      options.showAnswer.value = false;
      options.practiceItemIndex.value += 1;
    }
  }

  function prevSentence() {
    if (options.practiceItemIndex.value > 0) {
      options.practiceItemIndex.value -= 1;
    }
  }

  function handleSpaceWord(index: number) {
    options.playKeyTapFx();
    if (options.showAnswer.value) {
      nextSentence();
      return;
    }
    if (options.correctWordIndexes.value.length > 0 && options.wrongWordIndexes.value.length === 0) {
      options.checkWord(index);
      return;
    }
    if (options.wrongWordIndexes.value.length) {
      const sortedWrongIndexes = [...options.wrongWordIndexes.value].sort((a, b) => a - b);
      const currentWrongPos = sortedWrongIndexes.indexOf(index);
      if (currentWrongPos === sortedWrongIndexes.length - 1) {
        options.checkWord(index);
        return;
      }
      const nextWrongIndex = sortedWrongIndexes.find((item) => item > index) ?? sortedWrongIndexes[0];
      const nextWords = [...options.inputWords.value];
      nextWords[nextWrongIndex] = '';
      options.inputWords.value = nextWords;
      options.activeWordIndex.value = nextWrongIndex;
      options.rowRef.value?.focusWord(nextWrongIndex);
      return;
    }
    if (index >= options.words.value.length - 1) {
      options.checkWord(index);
      return;
    }

    const nextIndex = options.findNextEditableWordIndex(index, 'next');
    if (nextIndex === index) {
      options.checkWord(index);
      return;
    }
    options.activeWordIndex.value = nextIndex;
    options.rowRef.value?.focusWord(nextIndex);
  }

  function handleBackspaceEmpty(index: number) {
    if (options.showAnswer.value || index <= 0) return;
    options.playKeyTapFx();
    const prevIndex = options.findNextEditableWordIndex(index, 'prev');
    if (prevIndex === index) return;
    options.activeWordIndex.value = prevIndex;
    options.rowRef.value?.focusWordWithOptions(prevIndex, { select: false, toEnd: true });
  }

  function handleInputWord(index: number) {
    options.playKeyTapFx();
    options.activeWordIndex.value = index;
    if (!options.wrongWordIndexes.value.length) return;
    options.wrongWordIndexes.value = options.wrongWordIndexes.value.filter((item) => item !== index);
  }

  function handleActivateWord(index: number) {
    if (options.showAnswer.value) return;
    options.activeWordIndex.value = index;
    options.rowRef.value?.focusWord(index);
  }

  return {
    nextSentence,
    prevSentence,
    handleSpaceWord,
    handleBackspaceEmpty,
    handleInputWord,
    handleActivateWord,
  };
}
