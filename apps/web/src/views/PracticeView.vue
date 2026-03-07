<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { chapterIdParamSchema } from '@english/schemas';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getChapterSentences, getCourse, getCourses } from '../api/content';
import type { Chapter, Sentence, SentenceWordMeta } from '../api/types';
import WordInputRow from '../components/WordInputRow.vue';
import PracticeAnswerCard from '../components/PracticeAnswerCard.vue';
import { disposeTtsAudioUrls, getTtsAudioUrl } from '../composables/useTtsCache';

const route = useRoute();
const router = useRouter();
const chapterId = computed(() => {
  const parsed = chapterIdParamSchema.safeParse({ chapterId: route.params.chapterId });
  return parsed.success ? parsed.data.chapterId : 0;
});
const sentences = ref<Sentence[]>([]);
const sentenceIndex = ref(0);
const inputWords = ref<string[]>([]);
const activeWordIndex = ref(0);
const wrongWordIndexes = ref<number[]>([]);
const correctWordIndexes = ref<number[]>([]);
const wrongShakeNonce = ref(0);
const showAnswer = ref(false);
const solvedCurrentSentence = ref(false);
const score = ref(0);
const completedSentenceIndexes = ref<Set<number>>(new Set());
const answerRevealedAt = ref(0);
const elapsedSeconds = ref(0);
const phoneticMode = ref<'us' | 'uk'>('us');
const answerPreviewVisible = ref(false);
const summaryVisible = ref(false);
const summaryShownAt = ref(0);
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
let audioPlayer: HTMLAudioElement | null = null;
let timer: number | undefined;
const preloadedTtsMap = new Map<number, string>();
const typingFxPool: HTMLAudioElement[] = [];
const errorFx = new Audio('/sounds/error.mp3');
const rightFx = new Audio('/sounds/right.mp3');
const rowRef = ref<InstanceType<typeof WordInputRow> | null>(null);
let playRequestId = 0;

const currentSentence = computed(() => sentences.value[sentenceIndex.value] || null);
const completedCount = computed(() => completedSentenceIndexes.value.size);
const progressPercent = computed(() => {
  const total = sentences.value.length;
  if (!total) return 0;
  if (summaryVisible.value) return 100;
  const completedVisualCount = sentenceIndex.value + (showAnswer.value ? 1 : 0);
  return (completedVisualCount / total) * 100;
});
const firstHitRate = computed(() => {
  const total = sentences.value.length;
  if (!total) return 0;
  return Math.round((firstHitSentenceIndexes.value.size / total) * 100);
});
const averageSecondsPerSentence = computed(() => {
  const total = completedCount.value;
  if (!total) return 0;
  return Math.round(elapsedSeconds.value / total);
});
const completionRate = computed(() => {
  const total = sentences.value.length;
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
  if (completedCount.value === sentences.value.length && firstHitRate.value >= 80) return 'S';
  if (firstHitRate.value >= 60) return 'A';
  if (firstHitRate.value >= 40) return 'B';
  return 'C';
});
const answerTokens = computed(() => {
  if (!currentSentence.value) return [];
  return currentSentence.value.englishText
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
  const list = currentSentence.value?.wordMeta || [];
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
  currentSentence.value
    ? currentSentence.value.englishText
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

function normalizeWord(value: string) {
  return value.trim().replace(/[.,!?]/g, '').toLowerCase();
}

function resetForSentence() {
  inputWords.value = Array.from({ length: words.value.length }, () => '');
  activeWordIndex.value = 0;
  wrongWordIndexes.value = [];
  correctWordIndexes.value = [];
  showAnswer.value = false;
  answerPreviewVisible.value = false;
  solvedCurrentSentence.value = false;
  phoneticMode.value = 'us';
  nextTick(() => rowRef.value?.focusWord(0));
}

function resetPractice() {
  sentenceIndex.value = 0;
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
  resetForSentence();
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

function goPrevLesson() {
  if (!prevChapterId.value) return;
  router.push({
    name: 'practice',
    params: { chapterId: prevChapterId.value },
    query: navCourseId.value ? { courseId: String(navCourseId.value) } : undefined,
  });
}

function goNextLesson() {
  if (!nextChapterId.value) return;
  router.push({
    name: 'practice',
    params: { chapterId: nextChapterId.value },
    query: navCourseId.value ? { courseId: String(navCourseId.value) } : undefined,
  });
}

async function loadPracticeChapterData(id: number) {
  if (!id) return;
  resetAudioState();
  sentences.value = await getChapterSentences(id);
  await resolveLessonNavigation();
  resetPractice();
}

async function playSentence() {
  if (!currentSentence.value || !audioUnlocked.value) return;
  const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const requestId = ++playRequestId;
  const fallbackUrl = `${apiBase}/tts?text=${encodeURIComponent(currentSentence.value.englishText)}`;
  const cachedUrl = preloadedTtsMap.get(sentenceIndex.value);
  let audioUrl = cachedUrl || fallbackUrl;
  if (!cachedUrl) {
    try {
      audioUrl = await getTtsAudioUrl(apiBase, currentSentence.value.englishText);
    } catch {
      audioUrl = fallbackUrl;
    }
  }
  if (requestId !== playRequestId) return;
  preloadedTtsMap.set(sentenceIndex.value, audioUrl);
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

async function preloadSentenceTts(index: number) {
  if (!audioUnlocked.value) return;
  const sentence = sentences.value[index];
  if (!sentence) return;
  if (preloadedTtsMap.has(index)) return;
  const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  try {
    const audioUrl = await getTtsAudioUrl(apiBase, sentence.englishText);
    preloadedTtsMap.set(index, audioUrl);
  } catch {
    // Ignore preload failures and fall back to normal playback later.
  }
}

function startPracticeAudio() {
  if (audioUnlocked.value) return;
  audioUnlocked.value = true;
  void playSentence();
  void preloadSentenceTts(sentenceIndex.value + 1);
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

function checkWord(index: number) {
  if (summaryVisible.value) return;
  if (showAnswer.value) {
    nextSentence();
    return;
  }

  if (!words.value.length) return;
  totalChecks.value += 1;
  sentenceTryMap.value[sentenceIndex.value] = (sentenceTryMap.value[sentenceIndex.value] || 0) + 1;

  const wrongIndexes = words.value
    .map((targetWord, wordIndex) => {
      const typed = normalizeWord(inputWords.value[wordIndex] || '');
      const target = normalizeWord(targetWord);
      return typed !== target ? wordIndex : -1;
    })
    .filter((index) => index !== -1);

  if (wrongIndexes.length) {
    const wrongSet = new Set(wrongIndexes);
    correctWordIndexes.value = words.value
      .map((_, wordIndex) => wordIndex)
      .filter((wordIndex) => !wrongSet.has(wordIndex));
    wrongWordIndexes.value = wrongIndexes;
    wrongShakeNonce.value += 1;
    currentStreak.value = 0;
    playErrorFx();
    const firstWrongIndex = wrongIndexes[0];
    activeWordIndex.value = firstWrongIndex;
    nextTick(() => rowRef.value?.focusWord(firstWrongIndex));
    return;
  }

  correctWordIndexes.value = [];
  wrongWordIndexes.value = [];
  showAnswer.value = true;
  answerRevealedAt.value = Date.now();
  if (!solvedCurrentSentence.value) {
    solvedCurrentSentence.value = true;
    if ((sentenceTryMap.value[sentenceIndex.value] || 0) === 1) {
      const nextFirstHitSet = new Set(firstHitSentenceIndexes.value);
      nextFirstHitSet.add(sentenceIndex.value);
      firstHitSentenceIndexes.value = nextFirstHitSet;
    }
    if (!completedSentenceIndexes.value.has(sentenceIndex.value)) {
      const nextSet = new Set(completedSentenceIndexes.value);
      nextSet.add(sentenceIndex.value);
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

  const nextIndex = Math.min(index + 1, Math.max(words.value.length - 1, 0));
  activeWordIndex.value = nextIndex;
  rowRef.value?.focusWord(nextIndex);
}

function handleBackspaceEmpty(index: number) {
  if (showAnswer.value || index <= 0) return;
  playKeyTapFx();
  const prevIndex = index - 1;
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
  if (showAnswer.value && sentenceIndex.value === sentences.value.length - 1 && sentences.value.length > 0) {
    summaryVisible.value = true;
    summaryShownAt.value = Date.now();
    return;
  }
  if (sentenceIndex.value < sentences.value.length - 1) {
    if (!solvedCurrentSentence.value) {
      skippedCount.value += 1;
      currentStreak.value = 0;
    }
    showAnswer.value = false;
    sentenceIndex.value += 1;
  }
}

function prevSentence() {
  if (sentenceIndex.value > 0) {
    sentenceIndex.value -= 1;
  }
}

function formatTime(seconds: number) {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.ctrlKey && event.key === ';') {
    event.preventDefault();
    toggleAnswerPreview();
    return;
  }

  if (!audioUnlocked.value) {
    if (event.key === 'Enter') {
      event.preventDefault();
      startPracticeAudio();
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

watch(sentenceIndex, () => {
  resetForSentence();
  if (audioUnlocked.value) {
    void playSentence();
    void preloadSentenceTts(sentenceIndex.value + 1);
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
  errorFx.preload = 'auto';
  rightFx.preload = 'auto';
  errorFx.volume = 0.9;
  rightFx.volume = 0.9;
  errorFx.load();
  rightFx.load();
  await loadPracticeChapterData(chapterId.value);
  nextTick(() => rowRef.value?.focusWord(0));
  setTimeout(() => rowRef.value?.focusWord(0), 0);
  setTimeout(() => rowRef.value?.focusWord(0), 120);
  window.addEventListener('keydown', onGlobalKeydown);
  window.addEventListener('pointerdown', onGlobalPointerdown);
  timer = window.setInterval(() => {
    if (summaryVisible.value) return;
    elapsedSeconds.value += 1;
  }, 1000);
});

watch(chapterId, async (value, oldValue) => {
  if (!value || value === oldValue) return;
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
  <main class="practice-screen px-3 py-3 md:px-6 md:py-5">
    <header class="navbar min-h-0 px-1 py-3 md:px-2">
      <div class="flex-1 items-center gap-3">
        <button class="btn btn-ghost rounded-full" type="button" @click="$router.back()">
          <Icon icon="solar:alt-arrow-left-linear" class="text-xl" />
        </button>
        <div>
          <p class="text-xs uppercase tracking-[0.3em] text-base-content/40">Sentence Drill</p>
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-lg font-black md:text-2xl">Chapter {{ chapterId }} 句子练习</strong>
            <span class="text-sm text-base-content/55">第 {{ sentenceIndex + 1 }} / {{ sentences.length || 0 }} 句</span>
          </div>
        </div>
      </div>
      <div class="flex items-center gap-4 text-right">
        <div>
          <p class="text-[11px] uppercase tracking-[0.24em] text-base-content/45">Score</p>
          <p class="mt-1 text-2xl font-black text-primary">{{ score }}</p>
        </div>
        <div>
          <p class="text-[11px] uppercase tracking-[0.24em] text-base-content/45">Timer</p>
          <p class="mt-1 flex items-center gap-1 text-lg font-bold">
            <Icon icon="solar:clock-circle-linear" class="text-lg text-base-content/50" />
            {{ formatTime(elapsedSeconds) }}
          </p>
        </div>
      </div>
    </header>

    <div class="mt-3">
      <progress class="progress progress-primary h-2 w-full" :value="progressPercent" max="100"></progress>
    </div>

    <Transition name="answer-preview">
      <div v-if="answerPreviewVisible && currentSentence && !showAnswer" class="answer-preview-float">
        <PracticeAnswerCard
          variant="preview"
          :items="answerDisplayItems"
          :chinese-text="currentSentence.chineseText || '暂无中文释义'"
          :phonetic-mode="phoneticMode"
          @update:phonetic-mode="phoneticMode = $event"
          @replay="replaySentence"
        />
      </div>
    </Transition>

    <section
      v-if="currentSentence"
      class="practice-stage mt-4 gap-6 px-4 py-10 md:px-6 md:py-10"
    >
      <p v-if="!showAnswer" class="practice-hint max-w-4xl text-center text-lg font-semibold leading-8 text-base-content/70 md:text-2xl">
        {{ currentSentence.chineseText || '根据发音输入英文句子' }}
      </p>
      <WordInputRow
        v-if="!showAnswer"
        ref="rowRef"
        v-model="inputWords"
        :words="words"
        :active-index="activeWordIndex"
        :wrong-indexes="wrongWordIndexes"
        :readonly-indexes="correctWordIndexes"
        :enabled="audioUnlocked"
        :wrong-shake-nonce="wrongShakeNonce"
        @input-word="handleInputWord"
        @submit-word="checkWord"
        @space-word="handleSpaceWord"
        @backspace-empty="handleBackspaceEmpty"
        @activate-word="handleActivateWord"
        @request-start="startPracticeAudio"
      />
      <PracticeAnswerCard
        v-if="showAnswer"
        variant="inline"
        :items="answerDisplayItems"
        :chinese-text="currentSentence.chineseText || '暂无中文释义'"
        :phonetic-mode="phoneticMode"
        @update:phonetic-mode="phoneticMode = $event"
        @replay="replaySentence"
      />
      <div v-if="!audioUnlocked" class="start-overlay">
        <div class="card w-full max-w-xl rounded-[2rem] border border-base-300 bg-base-100 shadow-2xl">
          <div class="card-body items-center text-center">
            <div class="badge badge-primary badge-lg rounded-full">Ready</div>
            <h2 class="text-3xl font-black tracking-tight md:text-4xl">开始练习</h2>
            <p class="max-w-lg text-sm leading-7 text-base-content/65 md:text-base">
              点击后自动播放句子发音，后续切句也会自动朗读。按 Enter 也可以直接开始。
            </p>
            <button type="button" class="btn btn-primary mt-2 rounded-full px-8" @click="startPracticeAudio">
              <Icon icon="solar:play-line-duotone" class="text-lg" />
              <span>开始练习</span>
            </button>
          </div>
        </div>
      </div>
    </section>

    <section v-else class="practice-stage mt-4 justify-center px-6 py-12">
      <p class="text-lg text-base-content/60">该章节暂无句子。</p>
    </section>

    <footer class="shortcut-bar mt-4 flex flex-wrap justify-center gap-2">
      <button v-if="sentenceIndex > 0" type="button" class="btn btn-outline rounded-full" @click="prevSentence">
        <kbd><Icon icon="solar:alt-arrow-left-linear" /></kbd><span>上一句</span>
      </button>
      <button type="button" class="btn btn-outline rounded-full" @click="replaySentence">
        <kbd>Ctrl</kbd><kbd>'</kbd><span>播放发音</span>
      </button>
      <button type="button" class="btn btn-outline rounded-full" @click="toggleAnswerPreview">
        <kbd>Ctrl</kbd><kbd>;</kbd><span>显示答案</span>
      </button>
      <button type="button" class="btn btn-primary rounded-full" @click="checkWord(activeWordIndex)">
        <kbd>Enter</kbd><span>检查整句</span>
      </button>
      <button type="button" class="btn btn-outline rounded-full">
        <kbd>Space</kbd><span>跳到下一词 / 末词校验</span>
      </button>
      <button type="button" class="btn btn-outline rounded-full">
        <kbd>Backspace</kbd><span>空词回上一词</span>
      </button>
      <button v-if="sentenceIndex < sentences.length - 1" type="button" class="btn btn-outline rounded-full" @click="nextSentence">
        <kbd><Icon icon="solar:alt-arrow-right-linear" /></kbd><span>下一句</span>
      </button>
    </footer>

    <div v-if="summaryVisible" class="summary-mask">
      <section class="summary-modal card w-full max-w-6xl rounded-[2rem] border border-base-300 bg-base-100 shadow-2xl">
        <header class="summary-head flex flex-col gap-4 border-b border-base-300 px-6 py-5 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <p class="text-xs uppercase tracking-[0.3em] text-base-content/40">Practice Summary</p>
            <h2 class="mt-2 text-3xl font-black tracking-tight md:text-4xl">练习结算</h2>
          </div>
          <div class="summary-links flex flex-wrap gap-2">
            <button type="button" class="btn btn-outline rounded-full" @click="router.push('/')">回到首页</button>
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

.shortcut-bar :deep(.btn) {
  min-height: 2.8rem;
  gap: 0.5rem;
}

.shortcut-bar kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.8rem;
  height: 1.8rem;
  border-radius: 0.7rem;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 12%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 86%, transparent);
  padding: 0 0.45rem;
  font-size: 0.72rem;
  font-weight: 700;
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

:global(:root[data-theme="dark"]) .practice-screen {
  background:
    radial-gradient(circle at top left, rgba(247, 134, 49, 0.08), transparent 24%),
    linear-gradient(180deg, #14181d, #14181d);
}

:global(:root[data-theme="dark"]) .start-overlay {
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
