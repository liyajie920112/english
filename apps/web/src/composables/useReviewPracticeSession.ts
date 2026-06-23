import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import {
  getReviewPractice,
  submitReviewPracticeResults,
  syncReviewPracticeTime,
} from '../api/content';
import type { ReviewPracticeQuestion } from '../api/types';
import { shouldDeferReviewItemSubmission } from '../utils/reviewPracticeStages';

const STORAGE_PREFIX = 'english_review_practice_';

type SavedSession = {
  currentQuestionKey?: string;
  drafts: Record<string, string[]>;
  failedItemIds: number[];
  completedResults: Record<string, 'pass' | 'fail'>;
  completedQuestionKeys: string[];
  completedQuestionCount: number;
  totalPracticeSeconds: number;
};

function emptySavedSession(): SavedSession {
  return {
    drafts: {},
    failedItemIds: [],
    completedResults: {},
    completedQuestionKeys: [],
    completedQuestionCount: 0,
    totalPracticeSeconds: 0,
  };
}

function tokenize(text: string) {
  return text.match(/\S+/g) ?? [];
}

function wordBase(value: string) {
  return value.replace(/[.,!?;:]+$/g, '');
}

function normalize(value: string, ignoreCase: boolean) {
  const normalized = wordBase(value.trim()).replace(/[’‘]/g, "'");
  return ignoreCase ? normalized.toLowerCase() : normalized;
}

export function useReviewPracticeSession(options: {
  ignoreCase: () => boolean;
  autoShowAnswerAfter: () => number | null;
}) {
  const loading = shallowRef(true);
  const started = shallowRef(false);
  const completed = shallowRef(false);
  const empty = shallowRef(false);
  const submitting = shallowRef(false);
  const syncingTime = shallowRef(false);
  const errorMessage = shallowRef('');
  const feedbackMessage = shallowRef('');
  const planDayKey = shallowRef('');
  const questions = ref<ReviewPracticeQuestion[]>([]);
  const currentIndex = shallowRef(0);
  const answers = ref<string[]>([]);
  const activeWordIndex = shallowRef(0);
  const wrongIndexes = ref<number[]>([]);
  const correctionIndexes = ref<number[]>([]);
  const failedItemIds = ref<number[]>([]);
  const completedResults = ref<Record<string, 'pass' | 'fail'>>({});
  const completedQuestionKeys = ref<string[]>([]);
  const completedQuestionCount = shallowRef(0);
  const totalPracticeSeconds = shallowRef(0);
  const originalQuestionCount = shallowRef(0);
  const originalItemCount = shallowRef(0);
  const questionSubmitted = shallowRef(false);
  const wrongAttemptCount = shallowRef(0);
  let timer: ReturnType<typeof setInterval> | null = null;

  const currentQuestion = computed(() => questions.value[currentIndex.value] || null);
  const currentWords = computed(() => {
    const question = currentQuestion.value;
    if (!question) return [];
    if (question.kind === 'word_dictation') return [question.reviewItems[0]?.targetText || ''];
    return tokenize(question.sentence?.englishText || question.reviewItems[0]?.targetText || '');
  });
  const editableIndexes = computed(() => {
    const question = currentQuestion.value;
    if (!question) return [];
    if (question.kind !== 'word_cloze') return currentWords.value.map((_, index) => index);
    return Array.from(
      new Set(Object.values(question.targetTokenIndexes || {}).flat()),
    ).sort((a, b) => a - b);
  });
  const readonlyIndexes = computed(() =>
    currentWords.value.map((_, index) => index).filter((index) => !editableIndexes.value.includes(index)),
  );
  const answerText = computed(() => {
    const question = currentQuestion.value;
    if (!question) return '';
    return question.kind === 'word_dictation'
      ? question.reviewItems[0]?.targetText || ''
      : question.sentence?.englishText || '';
  });
  const hintText = computed(() => {
    const question = currentQuestion.value;
    if (!question) return '';
    if (question.kind === 'sentence_dictation') return question.sentence?.chineseText || question.reviewItems[0]?.targetMeaning || '听音频，写出完整句子';
    if (question.kind === 'word_dictation') return question.reviewItems[0]?.targetMeaning || '听音频，写出这个单词';
    return question.sentence?.chineseText || '只填写句子中留空的目标词';
  });
  const progressText = computed(() => `${Math.min(currentIndex.value + 1, questions.value.length)} / ${questions.value.length}`);
  const firstPassCount = computed(() => Object.values(completedResults.value).filter((result) => result === 'pass').length);
  const reinforceCount = computed(() => Object.values(completedResults.value).filter((result) => result === 'fail').length);

  function storageKey() {
    return `${STORAGE_PREFIX}${planDayKey.value}`;
  }

  function readSaved(dayKey: string) {
    try {
      const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${dayKey}`);
      return raw ? { ...emptySavedSession(), ...JSON.parse(raw) } as SavedSession : emptySavedSession();
    } catch {
      return emptySavedSession();
    }
  }

  function persist() {
    if (!planDayKey.value) return;
    const saved: SavedSession = {
      currentQuestionKey: currentQuestion.value?.key,
      drafts: {
        ...readSaved(planDayKey.value).drafts,
        ...(currentQuestion.value ? { [currentQuestion.value.key]: answers.value } : {}),
      },
      failedItemIds: failedItemIds.value,
      completedResults: completedResults.value,
      completedQuestionKeys: completedQuestionKeys.value,
      completedQuestionCount: completedQuestionCount.value,
      totalPracticeSeconds: totalPracticeSeconds.value,
    };
    sessionStorage.setItem(storageKey(), JSON.stringify(saved));
  }

  function setupQuestion() {
    wrongIndexes.value = [];
    correctionIndexes.value = [];
    questionSubmitted.value = false;
    wrongAttemptCount.value = 0;
    feedbackMessage.value = '';
    const question = currentQuestion.value;
    if (!question) {
      answers.value = [];
      return;
    }
    const saved = readSaved(planDayKey.value);
    const savedDraft = saved.drafts[question.key];
    if (savedDraft?.length === currentWords.value.length) {
      answers.value = [...savedDraft];
    } else {
      answers.value = currentWords.value.map((word, index) =>
        readonlyIndexes.value.includes(index) ? wordBase(word) : '',
      );
    }
    activeWordIndex.value = editableIndexes.value[0] ?? 0;
    persist();
  }

  async function load() {
    loading.value = true;
    started.value = false;
    completed.value = false;
    empty.value = false;
    errorMessage.value = '';
    try {
      const payload = await getReviewPractice();
      planDayKey.value = payload.planDayKey;
      questions.value = payload.questions;
      const saved = readSaved(payload.planDayKey);
      failedItemIds.value = saved.failedItemIds;
      completedResults.value = saved.completedResults;
      completedQuestionKeys.value = saved.completedQuestionKeys;
      completedQuestionCount.value = saved.completedQuestionCount;
      totalPracticeSeconds.value = Math.max(payload.practiceSeconds, saved.totalPracticeSeconds);
      originalQuestionCount.value = new Set([
        ...payload.questions.map((question) => question.key),
        ...saved.completedQuestionKeys,
      ]).size;
      originalItemCount.value = payload.itemCount + Object.keys(saved.completedResults).length;
      const savedIndex = payload.questions.findIndex((question) => question.key === saved.currentQuestionKey);
      currentIndex.value = savedIndex >= 0 ? savedIndex : 0;
      empty.value = payload.questions.length === 0;
      completed.value = false;
      setupQuestion();
    } catch (error: any) {
      errorMessage.value = error?.response?.data?.message || '智能复习加载失败，请稍后重试';
    } finally {
      loading.value = false;
    }
  }

  function start() {
    started.value = true;
    startTimer();
  }

  function markFailedItems(question: ReviewPracticeQuestion, invalidIndexes: number[]) {
    const failed = new Set(failedItemIds.value);
    if (question.kind === 'word_cloze') {
      question.reviewItems.forEach((item) => {
        const indexes = question.targetTokenIndexes?.[String(item.id)] || [];
        if (indexes.some((index) => invalidIndexes.includes(index))) failed.add(item.id);
      });
    } else {
      question.reviewItems.forEach((item) => failed.add(item.id));
    }
    failedItemIds.value = [...failed];
  }

  function validateCurrentAnswers() {
    return editableIndexes.value.filter(
      (index) => normalize(answers.value[index] || '', options.ignoreCase()) !== normalize(currentWords.value[index] || '', options.ignoreCase()),
    );
  }

  async function submitAttempt() {
    const question = currentQuestion.value;
    if (!question || submitting.value || questionSubmitted.value) return false;
    const invalidIndexes = validateCurrentAnswers();
    if (invalidIndexes.length) {
      wrongAttemptCount.value += 1;
      wrongIndexes.value = invalidIndexes;
      markFailedItems(question, invalidIndexes);
      const autoShowAfter = options.autoShowAnswerAfter();
      if (autoShowAfter && autoShowAfter > 0 && wrongAttemptCount.value >= autoShowAfter) {
        answers.value = currentWords.value.map((word, index) =>
          readonlyIndexes.value.includes(index) ? answers.value[index] : wordBase(word),
        );
        correctionIndexes.value = [...editableIndexes.value];
        feedbackMessage.value = '已显示正确答案，本题会按需巩固记录。';
        persist();
        return submitResolvedQuestion(question);
      }
      feedbackMessage.value = '有些内容还没写对，再听一次并修改后继续。';
      persist();
      return false;
    }

    return submitResolvedQuestion(question);
  }

  async function submitResolvedQuestion(question: ReviewPracticeQuestion) {
    submitting.value = true;
    errorMessage.value = '';
    try {
      const results = question.reviewItems.map((item) => ({
        reviewItemId: item.id,
        result: failedItemIds.value.includes(item.id) ? 'fail' as const : 'pass' as const,
      }));
      const settledResults = results.filter(
        (result) => !shouldDeferReviewItemSubmission(questions.value, currentIndex.value, result.reviewItemId),
      );
      if (settledResults.length) {
        await submitReviewPracticeResults(planDayKey.value, settledResults);
      }
      settledResults.forEach((result) => {
        completedResults.value[String(result.reviewItemId)] = result.result;
      });
      const isNewlyCompletedQuestion = !completedQuestionKeys.value.includes(question.key);
      if (isNewlyCompletedQuestion) {
        completedQuestionKeys.value = [...completedQuestionKeys.value, question.key];
        completedQuestionCount.value += 1;
      }
      correctionIndexes.value = [...editableIndexes.value];
      wrongIndexes.value = [];
      questionSubmitted.value = true;
      if (!settledResults.length) {
        feedbackMessage.value = '目标词预练完成，下一步放回原句中继续练习。';
      } else {
        feedbackMessage.value = settledResults.some((result) => result.result === 'fail')
          ? '本题已完成，错误项将在约 10 分钟后再次到期。'
          : '首次答对，记忆间隔已延长。';
      }
      persist();
      return true;
    } catch (error: any) {
      errorMessage.value = error?.response?.data?.message || '复习结果提交失败，请重试';
      return false;
    } finally {
      submitting.value = false;
    }
  }

  async function nextQuestion() {
    if (!questionSubmitted.value) return;
    if (currentIndex.value >= questions.value.length - 1) {
      completed.value = true;
      stopTimer();
      await syncTime();
      persist();
      return;
    }
    currentIndex.value += 1;
    setupQuestion();
  }

  function setActiveWord(index: number) {
    if (readonlyIndexes.value.includes(index)) return;
    activeWordIndex.value = index;
  }

  function moveEditable(direction: 1 | -1) {
    const position = editableIndexes.value.indexOf(activeWordIndex.value);
    const next = editableIndexes.value[position + direction];
    if (next !== undefined) activeWordIndex.value = next;
  }

  function onInputWord(index: number) {
    wrongIndexes.value = wrongIndexes.value.filter((item) => item !== index);
    persist();
  }

  function onSpaceWord() {
    moveEditable(1);
  }

  function onBackspaceEmpty() {
    moveEditable(-1);
  }

  async function syncTime() {
    if (!planDayKey.value || syncingTime.value || totalPracticeSeconds.value <= 0) return;
    syncingTime.value = true;
    try {
      const result = await syncReviewPracticeTime(planDayKey.value, totalPracticeSeconds.value);
      totalPracticeSeconds.value = result.practiceSeconds;
      persist();
    } catch (error: any) {
      errorMessage.value = error?.response?.data?.message || '练习时长同步失败';
      if (Number(error?.response?.status) === 403) stopTimer();
    } finally {
      syncingTime.value = false;
    }
  }

  function startTimer() {
    if (timer || completed.value) return;
    timer = setInterval(() => {
      totalPracticeSeconds.value += 1;
      if (totalPracticeSeconds.value % 30 === 0) void syncTime();
      persist();
    }, 1000);
  }

  function stopTimer() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stopTimer();
      void syncTime();
    } else if (started.value && !completed.value) {
      startTimer();
    }
  }

  onMounted(() => {
    void load();
    document.addEventListener('visibilitychange', handleVisibilityChange);
  });

  onUnmounted(() => {
    stopTimer();
    persist();
    void syncTime();
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  });

  return {
    loading,
    started,
    completed,
    empty,
    submitting,
    errorMessage,
    feedbackMessage,
    questions,
    currentIndex,
    currentQuestion,
    currentWords,
    answers,
    activeWordIndex,
    wrongIndexes,
    correctionIndexes,
    readonlyIndexes,
    answerText,
    hintText,
    progressText,
    questionSubmitted,
    totalPracticeSeconds,
    originalQuestionCount,
    originalItemCount,
    firstPassCount,
    reinforceCount,
    load,
    start,
    submitAttempt,
    nextQuestion,
    setActiveWord,
    onInputWord,
    onSpaceWord,
    onBackspaceEmpty,
    syncTime,
  };
}
