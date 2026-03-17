<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { chapterIdParamSchema } from '@english/schemas';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  addLearnedCourse,
  getChapterSentences,
  getMyChapterProgress,
  getCourse,
  getCourses,
  recordReviewSentence,
  reportChapterCompletion,
  touchChapterProgress,
} from '../api/content';
import type {
  Chapter,
  ChapterProgress,
  PracticeDifficulty,
  PracticeMode,
  PracticeUnit,
  PracticeUnitType,
  Sentence,
  SentenceWordMeta,
} from '../api/types';
import WordInputRow from '../components/WordInputRow.vue';
import PracticeAnswerCard from '../components/PracticeAnswerCard.vue';
import { useAuth } from '../composables/useAuth';
import { disposeTtsAudioUrls, getTtsAudioUrl } from '../composables/useTtsCache';

const route = useRoute();
const router = useRouter();
const { currentUser } = useAuth();
const source = computed(() => (route.query.source === 'mine' ? 'mine' : 'market'));
const chapterId = computed(() => {
  const parsed = chapterIdParamSchema.safeParse({ chapterId: route.params.chapterId });
  return parsed.success ? parsed.data.chapterId : 0;
});
const startMode = computed<'restart' | 'resume'>(() => (route.query.start === 'resume' ? 'resume' : 'restart'));
const difficulty = computed<PracticeDifficulty>(() => {
  const value = route.query.difficulty;
  return value === 'beginner' || value === 'intermediate' || value === 'advanced'
    ? value
    : (currentUser.value?.practiceDifficulty ?? 'advanced');
});
const practiceMode = computed<PracticeMode>(() => {
  const value = route.query.mode;
  return value === 'dictation' || value === 'listening' || value === 'translate' ? value : 'translate';
});
const sentences = ref<Sentence[]>([]);
const practiceItemIndex = ref(0);
const inputWords = ref<string[]>([]);
const activeWordIndex = ref(0);
const wrongWordIndexes = ref<number[]>([]);
const correctWordIndexes = ref<number[]>([]);
const wrongShakeNonce = ref(0);
const showAnswer = ref(false);
const forcedRevealMistakes = ref(false);
const solvedCurrentSentence = ref(false);
const score = ref(0);
const completedSentenceIndexes = ref<Set<number>>(new Set());
const answerRevealedAt = ref(0);
const elapsedSeconds = ref(0);
const answerPreviewVisible = ref(false);
const summaryVisible = ref(false);
const summaryShownAt = ref(0);
const exitPromptVisible = ref(false);
const totalChecks = ref(0);
const manualReplayCount = ref(0);
const firstHitSentenceIndexes = ref<Set<number>>(new Set());
const sentenceTryMap = ref<Record<number, number>>({});
const skippedCount = ref(0);
const currentStreak = ref(0);
const maxStreak = ref(0);
const audioUnlocked = ref(false);
const lessonChapters = ref<Chapter[]>([]);
const navCourseId = ref(0);
const chapterCompletionReported = ref(false);
const chapterProgress = ref<ChapterProgress | null>(null);
const reviewRecordedSentenceIds = ref<Set<number>>(new Set());
let audioPlayer: HTMLAudioElement | null = null;
let timer: number | undefined;
const preloadedTtsMap = new Map<number, string>();
const typingFxPool: HTMLAudioElement[] = [];
const errorFx = new Audio('/sounds/error.mp3');
const rightFx = new Audio('/sounds/right.mp3');
const rowRef = ref<InstanceType<typeof WordInputRow> | null>(null);
let playRequestId = 0;

const ttsPlaybackOptions = computed(() => ({
  voice: currentUser.value?.ttsVoice,
  rate: currentUser.value?.ttsRate,
  volume: currentUser.value?.ttsVolume,
}));
const phoneticMode = computed<'us' | 'uk'>(() =>
  currentUser.value?.ttsVoice?.startsWith('en-GB-') ? 'uk' : 'us',
);

interface PracticeItem {
  key: string;
  sentenceId: number;
  chapterId: number;
  type: PracticeUnitType;
  promptText: string;
  answerText: string;
  chineseText: string;
  sourceSentence: Sentence;
  wordMeta: SentenceWordMeta[];
}

function canonicalizePracticeText(value: string) {
  return value
    .trim()
    .replace(/[.,!?]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const practiceItems = computed<PracticeItem[]>(() => {
  const items: PracticeItem[] = [];
  const orderedTypes: PracticeUnitType[] =
    difficulty.value === 'beginner'
      ? ['phrase_word', 'chunk', 'combo_chunk', 'sentence']
      : difficulty.value === 'intermediate'
        ? ['chunk', 'combo_chunk', 'sentence']
        : ['sentence'];
  const typeOrder = new Map(orderedTypes.map((type, index) => [type, index]));

  for (const sentence of sentences.value) {
    const normalizedUnits = (sentence.practiceUnits || [])
      .filter((unit): unit is PracticeUnit => !!unit && !!unit.type && !!unit.answerText)
      .sort((a, b) => a.order - b.order);
    const fallbackUnit: PracticeUnit = {
      type: 'sentence',
      text: sentence.englishText,
      answerText: sentence.englishText,
      order: 0,
      meta: { chineseText: sentence.chineseText || '' },
    };
    const sourceUnits = normalizedUnits.some((unit) => unit.type === 'sentence') ? normalizedUnits : [fallbackUnit, ...normalizedUnits];
    const orderedUnits = sourceUnits
      .filter((unit) => typeOrder.has(unit.type))
      .sort((a, b) => {
        const typeDiff = (typeOrder.get(a.type) ?? 999) - (typeOrder.get(b.type) ?? 999);
        if (typeDiff !== 0) return typeDiff;
        return a.order - b.order;
      });
    const dedupedUnits: PracticeUnit[] = [];
    const seenByCanonical = new Map<string, number>();

    for (const unit of orderedUnits) {
      const canonical = canonicalizePracticeText(unit.answerText || unit.text || '');
      if (!canonical) continue;

      const existingIndex = seenByCanonical.get(canonical);
      if (existingIndex === undefined) {
        dedupedUnits.push(unit);
        seenByCanonical.set(canonical, dedupedUnits.length - 1);
        continue;
      }

      const existingUnit = dedupedUnits[existingIndex];
      if (unit.type === 'sentence' && existingUnit.type !== 'sentence') {
        dedupedUnits[existingIndex] = unit;
      }
    }

    for (const unit of dedupedUnits) {
      const answerText = (unit.answerText || unit.text || '').trim();
      if (!answerText) continue;
      const lowercaseWords = answerText
        .split(/\s+/)
        .map((word) => word.replace(/[.,!?]/g, '').toLowerCase())
        .filter(Boolean);
      const unitWordMeta = (sentence.wordMeta || []).filter((item) =>
        lowercaseWords.includes(item.word.trim().toLowerCase()),
      );
      items.push({
        key: `${sentence.id}-${unit.type}-${unit.order}`,
        sentenceId: sentence.id,
        chapterId: sentence.chapterId,
        type: unit.type,
        promptText: (unit.text || answerText).trim(),
        answerText,
        chineseText:
          typeof unit.meta?.meaning === 'string' && unit.meta.meaning.trim()
            ? unit.meta.meaning.trim()
            : typeof unit.meta?.chineseText === 'string' && unit.meta.chineseText.trim()
              ? unit.meta.chineseText.trim()
              : sentence.chineseText || '',
        sourceSentence: sentence,
        wordMeta: unitWordMeta.length ? unitWordMeta : sentence.wordMeta || [],
      });
    }
  }

  return items;
});

const currentPracticeItem = computed(() => practiceItems.value[practiceItemIndex.value] || null);
const currentSentence = computed(() => currentPracticeItem.value?.sourceSentence || null);
const completedCount = computed(() => completedSentenceIndexes.value.size);
const progressPercent = computed(() => {
  const total = practiceItems.value.length;
  if (!total) return 0;
  if (summaryVisible.value) return 100;
  const completedVisualCount = practiceItemIndex.value + (showAnswer.value ? 1 : 0);
  return (completedVisualCount / total) * 100;
});
const firstHitRate = computed(() => {
  const total = practiceItems.value.length;
  if (!total) return 0;
  return Math.round((firstHitSentenceIndexes.value.size / total) * 100);
});
const averageSecondsPerSentence = computed(() => {
  const total = completedCount.value;
  if (!total) return 0;
  return Math.round(elapsedSeconds.value / total);
});
const completionRate = computed(() => {
  const total = practiceItems.value.length;
  if (!total) return 0;
  return Math.round((completedCount.value / total) * 100);
});
const overallAccuracyRate = computed(() => {
  if (!totalChecks.value) return 0;
  return Math.round((completedCount.value / totalChecks.value) * 100);
});
const replayRate = computed(() => {
  const base = completedCount.value + manualReplayCount.value;
  if (!base) return 0;
  return Math.round((manualReplayCount.value / base) * 100);
});
const ringMetrics = computed(() => [
  { label: '完成率', percent: completionRate.value, display: `${completionRate.value}%`, color: '#f78631' },
  { label: '一次命中率', percent: firstHitRate.value, display: `${firstHitRate.value}%`, color: '#f59e0b' },
  { label: '整体正确率', percent: overallAccuracyRate.value, display: `${overallAccuracyRate.value}%`, color: '#22c55e' },
  { label: '重听占比', percent: replayRate.value, display: `${replayRate.value}%`, color: '#ef4444' },
]);
const gradeLetter = computed(() => {
  if (completedCount.value === practiceItems.value.length && firstHitRate.value >= 80) return 'S';
  if (firstHitRate.value >= 60) return 'A';
  if (firstHitRate.value >= 40) return 'B';
  return 'C';
});
const answerTokens = computed(() => {
  if (!currentPracticeItem.value) return [];
  return currentPracticeItem.value.answerText
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const punctMatch = token.match(/[.,!?]+$/);
      const punctuation = punctMatch ? punctMatch[0] : '';
      const word = token.replace(/[.,!?]+$/g, '');
      return { word, punctuation };
    });
});
const answerDisplayItems = computed(() =>
  answerTokens.value.map((token, idx) => {
    const meta = findWordMeta(token.word);
    return {
      word: token.word,
      punctuation: token.punctuation,
      phonetic: getPhonetic(token.word),
      pos: meta?.pos || '',
      meaning: meta?.meaning || '',
      underlineColor: answerColor(idx),
    };
  }),
);

const wordMetaMap = computed<Record<string, SentenceWordMeta>>(() => {
  const map: Record<string, SentenceWordMeta> = {};
  const list = currentPracticeItem.value?.wordMeta || [];
  for (const item of list) {
    const key = item.word.trim().toLowerCase();
    if (key && !map[key]) {
      map[key] = item;
    }
  }
  return map;
});

function findWordMeta(word: string) {
  return wordMetaMap.value[word.trim().toLowerCase()];
}

function getPhonetic(word: string) {
  const meta = findWordMeta(word);
  if (!meta) return '';
  if (phoneticMode.value === 'uk') {
    return meta.ukPhonetic || meta.usPhonetic || '';
  }
  return meta.usPhonetic || meta.ukPhonetic || '';
}
const words = computed(() =>
  currentPracticeItem.value
    ? currentPracticeItem.value.answerText
        .split(/\s+/)
        .filter(Boolean)
    : [],
);
const currentChapterPos = computed(() => lessonChapters.value.findIndex((chapter) => chapter.id === chapterId.value));
const prevChapterId = computed(() => {
  const pos = currentChapterPos.value;
  if (pos <= 0) return null;
  return lessonChapters.value[pos - 1]?.id ?? null;
});
const nextChapterId = computed(() => {
  const pos = currentChapterPos.value;
  if (pos < 0 || pos >= lessonChapters.value.length - 1) return null;
  return lessonChapters.value[pos + 1]?.id ?? null;
});
const showCorrectionRow = computed(() => forcedRevealMistakes.value && wrongWordIndexes.value.length > 0);
function difficultyCheckpointIndex(
  progress: ChapterProgress | null | undefined,
  currentMode: PracticeMode,
  currentDifficulty: PracticeDifficulty,
) {
  if (!progress) return 0;
  if (currentMode === 'translate') {
    if (currentDifficulty === 'beginner') return progress.translateBeginnerPracticeItemIndex || 0;
    if (currentDifficulty === 'intermediate') return progress.translateIntermediatePracticeItemIndex || 0;
    return progress.translateAdvancedPracticeItemIndex || 0;
  }
  if (currentMode === 'dictation') {
    if (currentDifficulty === 'beginner') return progress.dictationBeginnerPracticeItemIndex || 0;
    if (currentDifficulty === 'intermediate') return progress.dictationIntermediatePracticeItemIndex || 0;
    return progress.dictationAdvancedPracticeItemIndex || 0;
  }
  if (currentDifficulty === 'beginner') return progress.listeningBeginnerPracticeItemIndex || 0;
  if (currentDifficulty === 'intermediate') return progress.listeningIntermediatePracticeItemIndex || 0;
  return progress.listeningAdvancedPracticeItemIndex || 0;
}
const resumePracticeItemIndex = computed(() => {
  if (!chapterProgress.value || !practiceItems.value.length) return 0;
  return Math.min(
    Math.max(difficultyCheckpointIndex(chapterProgress.value, practiceMode.value, difficulty.value), 0),
    practiceItems.value.length - 1,
  );
});
const canResumeFromCheckpoint = computed(() => {
  if (!chapterProgress.value) return false;
  if (!practiceItems.value.length) return false;
  const checkpointIndex = difficultyCheckpointIndex(chapterProgress.value, practiceMode.value, difficulty.value);
  return checkpointIndex > 0 && checkpointIndex < practiceItems.value.length;
});
const currentChapter = computed(() => lessonChapters.value.find((chapter) => chapter.id === chapterId.value) || null);
const currentSourceSentenceIndex = computed(() => {
  const sentenceId = currentSentence.value?.id;
  if (!sentenceId) return 0;
  const index = sentences.value.findIndex((sentence) => sentence.id === sentenceId);
  return index >= 0 ? index : 0;
});
const visibleReadyPromptItems = computed(() => practiceItems.value);
const readyPromptVisible = computed(() => !!currentSentence.value && !audioUnlocked.value);
const ignoreCaseEnabled = computed(() => currentUser.value?.ignoreCase ?? true);
const ignorePersonNamesEnabled = computed(() => currentUser.value?.ignorePersonNames ?? false);
const autoShowAnswerAfter = computed(() => currentUser.value?.autoShowAnswerAfter ?? 3);
const autoAddReviewAfter = computed(() => currentUser.value?.autoAddReviewAfter ?? null);
const shouldShowChineseHint = computed(() => practiceMode.value === 'translate');
const isListeningMode = computed(() => practiceMode.value === 'listening');

function normalizeWord(value: string) {
  const sanitized = value.trim().replace(/[.,!?]/g, '');
  return ignoreCaseEnabled.value ? sanitized.toLowerCase() : sanitized;
}

function isIgnoredPersonNameWord(token: string) {
  if (!ignorePersonNamesEnabled.value) return false;
  const meta = findWordMeta(token.replace(/[.,!?]+$/g, ''));
  return meta?.posTag === 'person_name';
}

function getIgnoredWordIndexes() {
  return words.value
    .map((word, index) => (isIgnoredPersonNameWord(word) ? index : -1))
    .filter((index) => index !== -1);
}

function getReadonlyWordIndexes() {
  return Array.from(new Set([...correctWordIndexes.value, ...getIgnoredWordIndexes()])).sort((a, b) => a - b);
}

function markCurrentItemCompleted() {
  if (completedSentenceIndexes.value.has(practiceItemIndex.value)) return;

  const nextSet = new Set(completedSentenceIndexes.value);
  nextSet.add(practiceItemIndex.value);
  completedSentenceIndexes.value = nextSet;
  score.value = nextSet.size;
  solvedCurrentSentence.value = true;
  currentStreak.value += 1;
  maxStreak.value = Math.max(maxStreak.value, currentStreak.value);
}

function enterListeningModeItem() {
  if (!isListeningMode.value) return;
  forcedRevealMistakes.value = false;
  wrongWordIndexes.value = [];
  correctWordIndexes.value = [];
  answerPreviewVisible.value = false;
  showAnswer.value = true;
  answerRevealedAt.value = Date.now();
  markCurrentItemCompleted();
}

async function maybeReportChapterCompletionForListening() {
  if (!isListeningMode.value) return;
  if (chapterCompletionReported.value) return;
  if (!practiceItems.value.length || practiceItemIndex.value !== practiceItems.value.length - 1) return;

  chapterCompletionReported.value = true;
  await reportChapterCompletion(
    chapterId.value,
    difficulty.value,
    practiceMode.value,
    elapsedSeconds.value,
    currentSourceSentenceIndex.value,
    practiceItemIndex.value,
  ).catch(() => {
    chapterCompletionReported.value = false;
  });
}

function firstEditableWordIndex() {
  for (let index = 0; index < words.value.length; index += 1) {
    if (!isIgnoredPersonNameWord(words.value[index])) return index;
  }
  return 0;
}

function findNextEditableWordIndex(startIndex: number, direction: 'prev' | 'next') {
  const step = direction === 'next' ? 1 : -1;
  const readonlySet = new Set(getReadonlyWordIndexes());
  let index = startIndex + step;
  while (index >= 0 && index < words.value.length) {
    if (!readonlySet.has(index)) return index;
    index += step;
  }
  return startIndex;
}

function resetForSentence() {
  inputWords.value = words.value.map((word, index) => (isIgnoredPersonNameWord(word) ? word : ''));
  activeWordIndex.value = firstEditableWordIndex();
  wrongWordIndexes.value = [];
  correctWordIndexes.value = [];
  showAnswer.value = false;
  forcedRevealMistakes.value = false;
  answerPreviewVisible.value = false;
  solvedCurrentSentence.value = false;
  nextTick(() => rowRef.value?.focusWord(activeWordIndex.value));
}

function resetPractice() {
  practiceItemIndex.value = 0;
  completedSentenceIndexes.value = new Set();
  firstHitSentenceIndexes.value = new Set();
  sentenceTryMap.value = {};
  skippedCount.value = 0;
  currentStreak.value = 0;
  maxStreak.value = 0;
  totalChecks.value = 0;
  elapsedSeconds.value = 0;
  score.value = 0;
  summaryVisible.value = false;
  summaryShownAt.value = 0;
  chapterCompletionReported.value = false;
  reviewRecordedSentenceIds.value = new Set();
  resetForSentence();
}

function syncInitialSentenceIndex() {
  practiceItemIndex.value = startMode.value === 'resume' && canResumeFromCheckpoint.value ? resumePracticeItemIndex.value : 0;
}

function resetAudioState(options?: { keepUnlocked?: boolean }) {
  playRequestId += 1;
  audioPlayer?.pause();
  audioPlayer = null;
  preloadedTtsMap.clear();
  disposeTtsAudioUrls();
  if (!options?.keepUnlocked) {
    audioUnlocked.value = false;
  }
}

async function resolveLessonNavigation() {
  const queryCourseId = Number(route.query.courseId || 0);
  if (Number.isFinite(queryCourseId) && queryCourseId > 0) {
    navCourseId.value = queryCourseId;
    await addLearnedCourse(queryCourseId).catch(() => undefined);
    const course = await getCourse(queryCourseId);
    lessonChapters.value = [...(course.chapters || [])].sort((a, b) => a.order - b.order || a.id - b.id);
    return;
  }

  const courses = await getCourses();
  const matchedCourse = courses.find((course) => (course.chapters || []).some((chapter) => chapter.id === chapterId.value));
  if (!matchedCourse) {
    lessonChapters.value = [];
    navCourseId.value = 0;
    return;
  }

  navCourseId.value = matchedCourse.id;
  lessonChapters.value = [...(matchedCourse.chapters || [])].sort((a, b) => a.order - b.order || a.id - b.id);
}

async function loadCurrentChapterProgress() {
  const progressList = await getMyChapterProgress(navCourseId.value || undefined).catch(() => []);
  chapterProgress.value = progressList.find((item) => item.chapterId === chapterId.value) || null;
}

function goPrevLesson() {
  if (!prevChapterId.value) return;
  router.push({
    name: 'practice',
    params: { chapterId: prevChapterId.value },
    query: navCourseId.value
      ? { courseId: String(navCourseId.value), source: source.value, difficulty: difficulty.value, mode: practiceMode.value }
      : { difficulty: difficulty.value, mode: practiceMode.value },
  });
}

function goNextLesson() {
  if (!nextChapterId.value) return;
  router.push({
    name: 'practice',
    params: { chapterId: nextChapterId.value },
    query: navCourseId.value
      ? { courseId: String(navCourseId.value), source: source.value, difficulty: difficulty.value, mode: practiceMode.value }
      : { difficulty: difficulty.value, mode: practiceMode.value },
  });
}

async function loadPracticeChapterData(id: number) {
  if (!id) return;
  resetAudioState();
  sentences.value = await getChapterSentences(id);
  await resolveLessonNavigation();
  await loadCurrentChapterProgress();
  resetPractice();
  syncInitialSentenceIndex();
  resetForSentence();
}

async function playSentence() {
  if (!currentPracticeItem.value || !audioUnlocked.value) return;
  const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const requestId = ++playRequestId;
  const cachedUrl = preloadedTtsMap.get(practiceItemIndex.value);
  let audioUrl = cachedUrl;
  if (!cachedUrl) {
    try {
      audioUrl = await getTtsAudioUrl(apiBase, currentPracticeItem.value.answerText, ttsPlaybackOptions.value);
    } catch {
      return;
    }
  }
  if (!audioUrl) return;
  if (requestId !== playRequestId) return;
  preloadedTtsMap.set(practiceItemIndex.value, audioUrl);
  audioPlayer?.pause();
  audioPlayer = new Audio(audioUrl);
  audioPlayer.preload = 'auto';
  audioPlayer.pause();
  audioPlayer.currentTime = 0;
  void audioPlayer.play().catch(() => {
    // If browser blocks unexpectedly, user can manually retry by clicking play hint button.
  });
}

function replaySentence() {
  manualReplayCount.value += 1;
  void playSentence();
}

function openExitPrompt() {
  exitPromptVisible.value = true;
}

function closeExitPrompt() {
  exitPromptVisible.value = false;
  restoreTypingFocus();
}

async function persistExitPracticeProgress() {
  if (!audioUnlocked.value) return;
  if (summaryVisible.value) return;
  if (chapterCompletionReported.value) return;
  if (!chapterId.value || elapsedSeconds.value <= 0) return;
  const nextPracticeItemIndex =
    showAnswer.value && practiceItemIndex.value < practiceItems.value.length - 1
      ? practiceItemIndex.value + 1
      : practiceItemIndex.value;
  const nextSentenceIndex =
    showAnswer.value && currentSourceSentenceIndex.value < sentences.value.length - 1
      ? currentSourceSentenceIndex.value + 1
      : currentSourceSentenceIndex.value;
  await touchChapterProgress(
    chapterId.value,
    difficulty.value,
    practiceMode.value,
    elapsedSeconds.value,
    nextSentenceIndex,
    nextPracticeItemIndex,
  ).catch(() => undefined);
}

async function leaveToHome() {
  await persistExitPracticeProgress();
  exitPromptVisible.value = false;
  router.push({ name: 'HomeView' });
}

async function leaveToChapterList() {
  await persistExitPracticeProgress();
  exitPromptVisible.value = false;
  if (navCourseId.value) {
    router.push({
      name: 'course',
      params: { courseId: navCourseId.value },
      query: { source: source.value },
    });
    return;
  }
  router.push({ name: source.value === 'mine' ? 'mine' : 'plaza' });
}

async function preloadSentenceTts(index: number) {
  if (!audioUnlocked.value) return;
  const item = practiceItems.value[index];
  if (!item) return;
  if (preloadedTtsMap.has(index)) return;
  const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  try {
    const audioUrl = await getTtsAudioUrl(apiBase, item.answerText, ttsPlaybackOptions.value);
    preloadedTtsMap.set(index, audioUrl);
  } catch {
    // Ignore preload failures and fall back to normal playback later.
  }
}

function startPracticeAudio(mode: 'restart' | 'resume' = 'restart') {
  if (audioUnlocked.value) return;
  practiceItemIndex.value = mode === 'resume' && canResumeFromCheckpoint.value ? resumePracticeItemIndex.value : 0;
  resetForSentence();
  audioUnlocked.value = true;
  if (isListeningMode.value) {
    enterListeningModeItem();
  }
  void playSentence();
  void preloadSentenceTts(practiceItemIndex.value + 1);
  const focusIndex = Math.max(activeWordIndex.value, 0);
  nextTick(() => rowRef.value?.focusWord(focusIndex));
  setTimeout(() => rowRef.value?.focusWord(focusIndex), 0);
  setTimeout(() => rowRef.value?.focusWord(focusIndex), 120);
}

function toggleAnswerPreview() {
  if (!audioUnlocked.value || !currentSentence.value || showAnswer.value) return;
  answerPreviewVisible.value = !answerPreviewVisible.value;
}

function restoreTypingFocus() {
  if (!audioUnlocked.value || showAnswer.value || summaryVisible.value) return;
  nextTick(() => rowRef.value?.focusWord(activeWordIndex.value));
}

function onGlobalPointerdown(event: PointerEvent) {
  if (summaryVisible.value || !audioUnlocked.value) return;

  if (answerPreviewVisible.value) {
    answerPreviewVisible.value = false;
  }

  const target = event.target as HTMLElement | null;
  const interactive = target?.closest('button, a, input, textarea, select, [role="button"]');
  if (!interactive) {
    restoreTypingFocus();
  }
}

function playKeyTapFx() {
  let player = typingFxPool.find((audio) => audio.paused || audio.ended);
  if (!player) {
    player = new Audio('/sounds/typing.mp3');
    player.preload = 'auto';
    player.volume = 0.55;
    typingFxPool.push(player);
  }
  player.currentTime = 0;
  void player.play().catch(() => {
    // ignore blocked play
  });
}

function playSuccessFx() {
  rightFx.currentTime = 0;
  void rightFx.play().catch(() => {
    // ignore blocked play
  });
}

function playErrorFx() {
  errorFx.currentTime = 0;
  void errorFx.play().catch(() => {
    // ignore blocked play
  });
}

async function maybeRecordReviewSentence(wrongCount: number) {
  const sentenceId = currentPracticeItem.value?.sentenceId;
  const threshold = autoAddReviewAfter.value;
  if (!sentenceId || !threshold || wrongCount < threshold) return;
  if (reviewRecordedSentenceIds.value.has(sentenceId)) return;

  const next = new Set(reviewRecordedSentenceIds.value);
  next.add(sentenceId);
  reviewRecordedSentenceIds.value = next;

  try {
    await recordReviewSentence(sentenceId, wrongCount);
  } catch {
    const rollback = new Set(reviewRecordedSentenceIds.value);
    rollback.delete(sentenceId);
    reviewRecordedSentenceIds.value = rollback;
  }
}

function checkWord(index: number) {
  if (summaryVisible.value) return;
  if (showAnswer.value) {
    nextSentence();
    return;
  }

  if (!words.value.length) return;
  totalChecks.value += 1;
  sentenceTryMap.value[practiceItemIndex.value] = (sentenceTryMap.value[practiceItemIndex.value] || 0) + 1;
  if (practiceItemIndex.value === practiceItems.value.length - 1 && !chapterCompletionReported.value) {
    chapterCompletionReported.value = true;
    void reportChapterCompletion(
      chapterId.value,
      difficulty.value,
      practiceMode.value,
      elapsedSeconds.value,
      currentSourceSentenceIndex.value,
      practiceItemIndex.value,
    ).catch(() => {
      chapterCompletionReported.value = false;
    });
  }

  const wrongIndexes = words.value
    .map((targetWord, wordIndex) => {
      if (isIgnoredPersonNameWord(targetWord)) return -1;
      const typed = normalizeWord(inputWords.value[wordIndex] || '');
      const target = normalizeWord(targetWord);
      return typed !== target ? wordIndex : -1;
    })
    .filter((index) => index !== -1);

  if (wrongIndexes.length) {
    const currentTryCount = sentenceTryMap.value[practiceItemIndex.value] || 0;
    void maybeRecordReviewSentence(currentTryCount);
    const wrongSet = new Set(wrongIndexes);
    correctWordIndexes.value = words.value
      .map((_, wordIndex) => wordIndex)
      .filter((wordIndex) => !wrongSet.has(wordIndex) && !isIgnoredPersonNameWord(words.value[wordIndex]));
    wrongWordIndexes.value = wrongIndexes;
    wrongShakeNonce.value += 1;
    currentStreak.value = 0;
    playErrorFx();
    if (autoShowAnswerAfter.value && currentTryCount >= autoShowAnswerAfter.value) {
      forcedRevealMistakes.value = true;
      answerPreviewVisible.value = true;
      const firstWrongIndex = wrongIndexes[0];
      activeWordIndex.value = firstWrongIndex;
      nextTick(() => rowRef.value?.focusWord(firstWrongIndex));
      return;
    }
    const firstWrongIndex = wrongIndexes[0];
    activeWordIndex.value = firstWrongIndex;
    nextTick(() => rowRef.value?.focusWord(firstWrongIndex));
    return;
  }

  correctWordIndexes.value = [];
  wrongWordIndexes.value = [];
  showAnswer.value = true;
  forcedRevealMistakes.value = false;
  answerPreviewVisible.value = false;
  answerRevealedAt.value = Date.now();
  if (!solvedCurrentSentence.value) {
    solvedCurrentSentence.value = true;
    if ((sentenceTryMap.value[practiceItemIndex.value] || 0) === 1) {
      const nextFirstHitSet = new Set(firstHitSentenceIndexes.value);
      nextFirstHitSet.add(practiceItemIndex.value);
      firstHitSentenceIndexes.value = nextFirstHitSet;
    }
    if (!completedSentenceIndexes.value.has(practiceItemIndex.value)) {
      const nextSet = new Set(completedSentenceIndexes.value);
      nextSet.add(practiceItemIndex.value);
      completedSentenceIndexes.value = nextSet;
      score.value = nextSet.size;
      currentStreak.value += 1;
      maxStreak.value = Math.max(maxStreak.value, currentStreak.value);
    }
    playSuccessFx();
  }
}

function handleSpaceWord(index: number) {
  playKeyTapFx();
  if (showAnswer.value) {
    nextSentence();
    return;
  }
  if (correctWordIndexes.value.length > 0 && wrongWordIndexes.value.length === 0) {
    checkWord(index);
    return;
  }
  if (wrongWordIndexes.value.length) {
    const sortedWrongIndexes = [...wrongWordIndexes.value].sort((a, b) => a - b);
    const currentWrongPos = sortedWrongIndexes.indexOf(index);
    if (currentWrongPos === sortedWrongIndexes.length - 1) {
      checkWord(index);
      return;
    }
    const nextWrongIndex = sortedWrongIndexes.find((item) => item > index) ?? sortedWrongIndexes[0];
    const nextWords = [...inputWords.value];
    nextWords[nextWrongIndex] = '';
    inputWords.value = nextWords;
    activeWordIndex.value = nextWrongIndex;
    rowRef.value?.focusWord(nextWrongIndex);
    return;
  }
  if (index >= words.value.length - 1) {
    checkWord(index);
    return;
  }

  const nextIndex = findNextEditableWordIndex(index, 'next');
  if (nextIndex === index) {
    checkWord(index);
    return;
  }
  activeWordIndex.value = nextIndex;
  rowRef.value?.focusWord(nextIndex);
}

function handleBackspaceEmpty(index: number) {
  if (showAnswer.value || index <= 0) return;
  playKeyTapFx();
  const prevIndex = findNextEditableWordIndex(index, 'prev');
  if (prevIndex === index) return;
  activeWordIndex.value = prevIndex;
  rowRef.value?.focusWordWithOptions(prevIndex, { select: false, toEnd: true });
}

function handleInputWord(index: number) {
  playKeyTapFx();
  activeWordIndex.value = index;
  if (!wrongWordIndexes.value.length) return;
  wrongWordIndexes.value = wrongWordIndexes.value.filter((item) => item !== index);
}

function handleActivateWord(index: number) {
  if (showAnswer.value) return;
  activeWordIndex.value = index;
  rowRef.value?.focusWord(index);
}

function nextSentence() {
  if (summaryVisible.value) return;
  if (showAnswer.value && practiceItemIndex.value === practiceItems.value.length - 1 && practiceItems.value.length > 0) {
    void maybeReportChapterCompletionForListening().finally(() => {
      summaryVisible.value = true;
      summaryShownAt.value = Date.now();
    });
    return;
  }
  if (practiceItemIndex.value < practiceItems.value.length - 1) {
    if (!solvedCurrentSentence.value) {
      skippedCount.value += 1;
      currentStreak.value = 0;
    }
    showAnswer.value = false;
    practiceItemIndex.value += 1;
  }
}

function prevSentence() {
  if (practiceItemIndex.value > 0) {
    practiceItemIndex.value -= 1;
  }
}

function formatTime(seconds: number) {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (!isListeningMode.value && event.ctrlKey && event.key === ';') {
    event.preventDefault();
    toggleAnswerPreview();
    return;
  }

  if (exitPromptVisible.value) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeExitPrompt();
    }
    return;
  }

  if (!audioUnlocked.value) {
    if (event.key === 'Enter') {
      event.preventDefault();
      startPracticeAudio(startMode.value);
    }
    return;
  }

  if (summaryVisible.value) {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (Date.now() - summaryShownAt.value < 220) return;
      resetPractice();
    }
    return;
  }

  if (event.shiftKey && event.key === 'ArrowLeft') {
    if (practiceItemIndex.value > 0) {
      event.preventDefault();
      prevSentence();
    }
    return;
  }

  if (event.shiftKey && event.key === 'ArrowRight') {
    if (practiceItemIndex.value < practiceItems.value.length - 1) {
      event.preventDefault();
      nextSentence();
    }
    return;
  }

  if (event.ctrlKey && event.key === "'") {
    event.preventDefault();
    replaySentence();
    return;
  }

  if (!showAnswer.value) return;

  const isNextKey =
    event.key === 'ArrowRight' || event.key === 'Enter' || event.key === ' ' || event.code === 'Space';
  if (isNextKey) {
    if (Date.now() - answerRevealedAt.value < 120) return;
    event.preventDefault();
    nextSentence();
  }
}

function answerColor(index: number) {
  const palette = ['#f78631', '#64748b', '#22c55e', '#ef4444', '#eab308', '#0ea5e9'];
  return palette[index % palette.length];
}

watch(practiceItemIndex, () => {
  resetForSentence();
  if (audioUnlocked.value) {
    if (isListeningMode.value) {
      enterListeningModeItem();
    }
    void playSentence();
    void preloadSentenceTts(practiceItemIndex.value + 1);
  }
});

watch(audioUnlocked, (ready) => {
  if (!ready) return;
  const focusIndex = Math.max(activeWordIndex.value, 0);
  nextTick(() => rowRef.value?.focusWord(focusIndex));
});

onMounted(async () => {
  if (!chapterId.value) return;
  completedSentenceIndexes.value = new Set();
  firstHitSentenceIndexes.value = new Set();
  sentenceTryMap.value = {};
  skippedCount.value = 0;
  currentStreak.value = 0;
  maxStreak.value = 0;
  totalChecks.value = 0;
  manualReplayCount.value = 0;
  summaryVisible.value = false;
  summaryShownAt.value = 0;
  score.value = 0;
  chapterCompletionReported.value = false;
  errorFx.preload = 'auto';
  rightFx.preload = 'auto';
  errorFx.volume = 0.9;
  rightFx.volume = 0.9;
  errorFx.load();
  rightFx.load();
  await loadPracticeChapterData(chapterId.value);
  nextTick(() => rowRef.value?.focusWord(activeWordIndex.value));
  setTimeout(() => rowRef.value?.focusWord(activeWordIndex.value), 0);
  setTimeout(() => rowRef.value?.focusWord(activeWordIndex.value), 120);
  window.addEventListener('keydown', onGlobalKeydown);
  window.addEventListener('pointerdown', onGlobalPointerdown);
  timer = window.setInterval(() => {
    if (!audioUnlocked.value) return;
    if (summaryVisible.value) return;
    elapsedSeconds.value += 1;
  }, 1000);
});

watch(chapterId, async (value, oldValue) => {
  if (!value || value === oldValue) return;
  chapterCompletionReported.value = false;
  await loadPracticeChapterData(value);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown);
  window.removeEventListener('pointerdown', onGlobalPointerdown);
  if (timer) window.clearInterval(timer);
  if (audioPlayer) {
    audioPlayer.pause();
    audioPlayer = null;
  }
  preloadedTtsMap.clear();
  typingFxPool.length = 0;
  disposeTtsAudioUrls();
});
</script>

<template>
  <main class="practice-screen px-3 py-3 md:px-6 md:py-4">
    <header class="flex h-[50px] items-center justify-between px-1 md:px-2">
      <div class="flex min-w-0 items-center gap-3">
        <button class="btn btn-ghost btn-sm rounded-full" type="button" @click="openExitPrompt">
          <Icon icon="solar:alt-arrow-left-linear" class="text-lg" />
        </button>
        <div class="flex min-w-0 items-center gap-2.5">
          <strong class="truncate text-base font-black md:text-lg">{{ currentChapter?.title || `Chapter ${chapterId}` }}</strong>
          <span class="shrink-0 text-sm text-base-content/55">第 {{ practiceItemIndex + 1 }} / {{ practiceItems.length || 0 }} 题</span>
        </div>
      </div>
      <div class="flex shrink-0 items-center gap-4 text-sm font-semibold text-base-content/62 md:gap-5">
        <div class="flex items-center gap-1.5">
          <span class="text-base-content/45">分数</span>
          <strong class="text-lg font-black text-primary">{{ score }}</strong>
        </div>
        <div class="flex items-center gap-1.5">
          <Icon icon="solar:clock-circle-linear" class="text-base text-base-content/50" />
          <strong class="text-base font-bold text-base-content">{{ formatTime(elapsedSeconds) }}</strong>
        </div>
      </div>
    </header>

    <div v-if="exitPromptVisible" class="modal modal-open">
      <div class="modal-box w-11/12 max-w-xl rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
        <div class="flex items-center justify-between border-b border-base-300 px-5 py-4 md:px-6">
          <h3 class="text-xl font-black tracking-tight md:text-2xl">退出游戏</h3>
          <button type="button" class="btn btn-ghost btn-circle btn-sm" @click="closeExitPrompt">
            <Icon icon="solar:close-line-duotone" class="text-xl" />
          </button>
        </div>

        <div class="space-y-4 px-5 py-5 md:px-6 md:py-6">
          <div role="alert" class="alert border-0 rounded-2xl bg-primary/8 px-4 py-3 text-primary">
            <span class="justify-center text-center text-sm font-semibold leading-6 md:text-base">
              每一次的进步都值得骄傲，休息后再继续前进吧！
            </span>
          </div>

          <div class="grid gap-3">
            <button
              type="button"
              class="btn btn-ghost h-14 justify-between rounded-[1rem] border border-base-300 bg-base-100 px-4 text-left text-base font-bold shadow-none hover:border-primary/30 hover:bg-base-200/55 md:h-16 md:px-5 md:text-lg"
              @click="leaveToHome"
            >
              <span class="inline-flex items-center gap-3">
                <Icon icon="solar:home-2-linear" class="text-xl text-base-content/55 md:text-2xl" />
                <span>返回首页</span>
              </span>
              <Icon icon="solar:alt-arrow-right-linear" class="text-xl text-base-content/35 md:text-2xl" />
            </button>

          <button
              type="button"
              class="btn btn-ghost h-14 justify-between rounded-[1rem] border border-base-300 bg-base-100 px-4 text-left text-base font-bold shadow-none hover:border-primary/30 hover:bg-base-200/55 md:h-16 md:px-5 md:text-lg"
              @click="leaveToChapterList"
            >
              <span class="inline-flex items-center gap-3">
                <Icon icon="solar:list-check-minimalistic-linear" class="text-xl text-base-content/55 md:text-2xl" />
                <span>返回章节列表</span>
              </span>
              <Icon icon="solar:alt-arrow-right-linear" class="text-xl text-base-content/35 md:text-2xl" />
            </button>
          </div>

          <button type="button" class="btn btn-primary btn-md btn-block rounded-[0.95rem] md:btn-lg" @click="closeExitPrompt">
            <Icon icon="solar:play-line-duotone" class="text-xl md:text-2xl" />
            <span>继续游戏</span>
          </button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button type="button" @click="closeExitPrompt">关闭</button>
      </form>
    </div>

    <div class="mt-2">
      <progress class="progress progress-primary h-2 w-full" :value="progressPercent" max="100"></progress>
    </div>

    <Transition name="answer-preview">
      <div v-if="answerPreviewVisible && currentSentence && (!showAnswer || forcedRevealMistakes)" class="answer-preview-float">
        <PracticeAnswerCard
          variant="preview"
          :items="answerDisplayItems"
          :chinese-text="currentPracticeItem?.chineseText || currentSentence?.chineseText || '暂无中文释义'"
          :phonetic-mode="phoneticMode"
          @replay="replaySentence"
        />
      </div>
    </Transition>

    <section
      v-if="currentSentence"
      class="practice-stage mt-4 gap-6 px-4 py-10 md:px-6 md:py-10"
    >
      <p
        v-if="!showAnswer && shouldShowChineseHint"
        class="practice-hint max-w-4xl text-center text-lg font-semibold leading-8 text-base-content/70 md:text-2xl"
      >
        {{ currentPracticeItem?.chineseText || currentSentence?.chineseText || '根据发音输入英文内容' }}
      </p>
      <WordInputRow
        v-if="(!showAnswer || showCorrectionRow) && !isListeningMode"
        ref="rowRef"
        v-model="inputWords"
        :words="words"
        :active-index="activeWordIndex"
        :wrong-indexes="wrongWordIndexes"
        :readonly-indexes="getReadonlyWordIndexes()"
        :correction-indexes="showCorrectionRow ? wrongWordIndexes : []"
        :enabled="audioUnlocked && !showAnswer"
        :wrong-shake-nonce="wrongShakeNonce"
        @input-word="handleInputWord"
        @submit-word="checkWord"
        @space-word="handleSpaceWord"
        @backspace-empty="handleBackspaceEmpty"
        @activate-word="handleActivateWord"
        @request-start="startPracticeAudio(startMode)"
      />
      <PracticeAnswerCard
        v-if="showAnswer && !forcedRevealMistakes"
        variant="inline"
        :items="answerDisplayItems"
        :chinese-text="currentPracticeItem?.chineseText || currentSentence?.chineseText || '暂无中文释义'"
        :phonetic-mode="phoneticMode"
        @replay="replaySentence"
      />
    </section>

    <section v-else class="practice-stage mt-4 justify-center px-6 py-12">
      <p class="text-lg text-base-content/60">该章节暂无句子。</p>
    </section>

    <footer class="mt-4">
      <div class="mx-auto flex max-w-6xl flex-wrap justify-center gap-3">
        <button
          v-if="practiceItemIndex > 0"
          type="button"
          class="btn btn-ghost h-10 w-10 min-h-0 rounded-lg border border-base-300/70 bg-base-100 p-0 text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary hover:shadow-sm"
          title="上一句 (Shift + ←)"
          @click="prevSentence"
        >
          <Icon icon="solar:alt-arrow-left-linear" class="text-base text-base-content/66" />
        </button>

        <button
          type="button"
          class="btn btn-ghost h-10 min-h-0 gap-1.5 rounded-lg border border-base-300/70 bg-base-100 px-3 py-0 normal-case text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary hover:shadow-sm"
          @click="replaySentence"
        >
          <span class="flex items-center gap-0.5">
            <span class="badge badge-ghost badge-sm font-mono">Ctrl</span>
            <span class="badge badge-ghost badge-sm font-mono">'</span>
          </span>
          <span class="font-medium">播放发音</span>
        </button>

        <button
          v-if="!isListeningMode"
          type="button"
          class="btn btn-ghost h-10 min-h-0 gap-1.5 rounded-lg border border-base-300/70 bg-base-100 px-3 py-0 normal-case text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary hover:shadow-sm"
          @click="toggleAnswerPreview"
        >
          <span class="flex items-center gap-0.5">
            <span class="badge badge-ghost badge-sm font-mono">Ctrl</span>
            <span class="badge badge-ghost badge-sm font-mono">;</span>
          </span>
          <span class="font-medium">显示答案</span>
        </button>

        <button
          v-if="!isListeningMode"
          type="button"
          class="btn btn-ghost h-10 min-h-0 gap-1.5 rounded-lg border border-base-300/70 bg-base-100 px-3 py-0 normal-case text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary hover:shadow-sm"
          @click="checkWord(activeWordIndex)"
        >
          <span class="badge badge-ghost badge-sm font-mono">Enter</span>
          <span class="font-medium">提交</span>
        </button>

        <button
          v-if="practiceItemIndex < practiceItems.length - 1"
          type="button"
          class="btn btn-ghost h-10 w-10 min-h-0 rounded-lg border border-base-300/70 bg-base-100 p-0 text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary hover:shadow-sm"
          title="下一句 (Shift + →)"
          @click="nextSentence"
        >
          <Icon icon="solar:alt-arrow-right-linear" class="text-base text-base-content/66" />
        </button>
      </div>
    </footer>

    <div v-if="readyPromptVisible" class="modal modal-open">
      <div class="modal-box h-[500px] w-11/12 max-w-2xl rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
        <div class="flex items-center justify-between border-b border-base-300 px-5 py-4 md:px-6">
          <div>
            <h3 class="text-xl font-black tracking-tight md:text-2xl">练习内容</h3>
          </div>
          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-transparent text-base-content/72 transition hover:bg-primary/8 hover:text-primary"
            @click="startPracticeAudio(startMode)"
          >
            <Icon icon="mdi:close" class="text-[1.35rem]" />
          </button>
        </div>

        <div class="h-[calc(500px-73px)] space-y-2 overflow-y-auto px-5 py-5 md:px-6 md:py-6">
          <div
            v-for="(item, index) in visibleReadyPromptItems"
            :key="item.key"
            class="rounded-xl px-3 py-2 text-sm leading-6 text-base-content/76"
            :class="
              index === resumePracticeItemIndex && startMode === 'resume'
                ? 'bg-primary/10 font-semibold text-primary'
                : 'bg-base-200/45'
            "
          >
            <span class="mr-2 text-xs font-semibold text-base-content/38">{{ index + 1 }}.</span>
            <span>{{ item.answerText }}</span>
          </div>
        </div>
      </div>
      <div class="modal-backdrop bg-black/50"></div>
    </div>

    <div v-if="summaryVisible" class="summary-mask">
      <section class="summary-modal card w-full max-w-6xl rounded-[2rem] border border-base-300 bg-base-100 shadow-2xl">
        <header class="summary-head flex flex-col gap-4 border-b border-base-300 px-6 py-5 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <p class="text-xs uppercase tracking-[0.3em] text-base-content/40">Practice Summary</p>
            <h2 class="mt-2 text-3xl font-black tracking-tight md:text-4xl">练习结算</h2>
          </div>
          <div class="summary-links flex flex-wrap gap-2">
            <button type="button" class="btn btn-outline rounded-full" @click="router.push({ name: 'HomeView' })">回到首页</button>
            <button type="button" class="btn btn-outline rounded-full" @click="router.back()">课程列表</button>
          </div>
        </header>

        <section class="summary-grade grid gap-5 border-b border-base-300 px-6 py-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:px-8">
          <div class="grade-left flex items-end gap-3">
            <strong class="text-7xl font-black leading-none text-primary md:text-8xl">{{ gradeLetter }}</strong>
            <span class="pb-2 text-3xl font-bold text-base-content/75 md:text-5xl">/ {{ score }} 分</span>
          </div>
          <div class="grade-right grid grid-cols-3 gap-3">
            <div class="rounded-[1.4rem] border border-base-300 bg-base-200/60 p-4 text-center">
              <strong class="block text-4xl font-black">{{ completedCount }}</strong><span class="mt-1 block text-sm text-base-content/55">完成</span>
            </div>
            <div class="rounded-[1.4rem] border border-base-300 bg-base-200/60 p-4 text-center">
              <strong class="block text-4xl font-black">{{ firstHitSentenceIndexes.size }}</strong><span class="mt-1 block text-sm text-base-content/55">一次命中</span>
            </div>
            <div class="rounded-[1.4rem] border border-base-300 bg-base-200/60 p-4 text-center">
              <strong class="block text-4xl font-black">{{ skippedCount }}</strong><span class="mt-1 block text-sm text-base-content/55">跳过</span>
            </div>
          </div>
        </section>

        <section class="summary-stats stats stats-vertical border-b border-base-300 bg-base-100 lg:stats-horizontal">
          <article class="stat place-items-center px-6 py-5 text-center">
            <p class="stat-title">练习时长</p>
            <strong class="stat-value text-4xl">{{ formatTime(elapsedSeconds) }}</strong>
          </article>
          <article class="stat place-items-center px-6 py-5 text-center">
            <p class="stat-title">答题次数</p>
            <strong class="stat-value text-4xl">{{ totalChecks }}</strong>
          </article>
          <article class="stat place-items-center px-6 py-5 text-center">
            <p class="stat-title">最大连击</p>
            <strong class="stat-value text-4xl">{{ maxStreak }}</strong>
          </article>
        </section>

        <section class="summary-analysis px-6 py-6 lg:px-8">
          <h3 class="text-2xl font-black tracking-tight">数据分析</h3>
          <div class="analysis-grid mt-5 grid gap-4 md:grid-cols-3 xl:grid-cols-5">
            <article
              v-for="item in ringMetrics"
              :key="item.label"
              class="ring-card rounded-[1.6rem] border border-base-300 bg-base-100 p-5 text-center shadow-sm"
            >
              <div class="flex justify-center">
                <div
                  class="radial-progress"
                  :style="{
                    '--value': String(item.percent),
                    '--size': '7rem',
                    '--thickness': '0.7rem',
                    color: item.color,
                  }"
                  role="progressbar"
                >
                  <strong class="text-base font-black text-base-content">{{ item.display }}</strong>
                </div>
              </div>
              <span class="mt-4 block text-base font-semibold text-base-content/70">{{ item.label }}</span>
            </article>
            <article class="ring-card ring-text rounded-[1.6rem] border border-base-300 bg-base-100 p-5 text-center shadow-sm">
              <div class="flex justify-center">
                <div
                  class="radial-progress text-base-content/30"
                  :style="{
                    '--value': '100',
                    '--size': '7rem',
                    '--thickness': '0.7rem',
                  }"
                  role="progressbar"
                >
                  <strong class="text-base font-black text-base-content">{{ averageSecondsPerSentence }}秒</strong>
                </div>
              </div>
              <span class="mt-4 block text-base font-semibold text-base-content/70">平均用时</span>
            </article>
          </div>
        </section>

        <footer class="summary-actions flex flex-wrap justify-end gap-3 border-t border-base-300 px-6 py-5 lg:px-8">
          <button type="button" class="btn btn-outline rounded-full" :disabled="!prevChapterId" @click="goPrevLesson">上一课</button>
          <button type="button" class="btn btn-primary rounded-full px-8" @click="resetPractice">再来一次</button>
          <button type="button" class="btn btn-outline rounded-full" :disabled="!nextChapterId" @click="goNextLesson">下一课</button>
        </footer>
      </section>
    </div>
  </main>
</template>

<style scoped>
.practice-screen {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background:
    radial-gradient(circle at top left, color-mix(in srgb, var(--color-primary) 10%, transparent), transparent 22%),
    linear-gradient(180deg, var(--color-base-200), var(--color-base-200));
}

.answer-preview-float {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  width: min(680px, calc(100vw - 32px));
  z-index: 44;
}

.answer-preview-enter-active,
.answer-preview-leave-active {
  transition: transform 0.32s ease, opacity 0.32s ease;
}

.answer-preview-enter-from,
.answer-preview-leave-to {
  transform: translateX(-50%) translateY(-110%);
  opacity: 0;
}

.answer-preview-enter-to,
.answer-preview-leave-from {
  transform: translateX(-50%) translateY(0);
  opacity: 1;
}

.practice-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  overflow: hidden;
}

.start-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: grid;
  place-items: center;
  padding: 24px;
  background: color-mix(in srgb, var(--color-base-100) 76%, transparent);
  backdrop-filter: blur(10px);
}

.summary-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 16px;
  background: color-mix(in srgb, var(--color-neutral) 58%, transparent);
  backdrop-filter: blur(10px);
}

.summary-modal {
  max-height: calc(100vh - 32px);
  overflow: auto;
}

:global(:root[data-theme-mode="dark"]) .practice-screen {
  background:
    radial-gradient(circle at top left, rgba(247, 134, 49, 0.08), transparent 24%),
    linear-gradient(180deg, #14181d, #14181d);
}

:global(:root[data-theme-mode="dark"]) .start-overlay {
  background: rgba(15, 17, 21, 0.76);
}

@media (max-width: 768px) {
  .practice-stage {
    min-height: 0;
  }

  .answer-preview-float {
    width: min(680px, calc(100vw - 20px));
  }
}
</style>
