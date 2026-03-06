<script setup lang="ts">
import { chapterIdParamSchema } from '@english/schemas';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getChapterSentences, getCourse, getCourses } from '../api/content';
import type { Chapter, Sentence, SentenceWordMeta } from '../api/types';
import WordInputRow from '../components/WordInputRow.vue';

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
const showAnswer = ref(false);
const solvedCurrentSentence = ref(false);
const score = ref(0);
const completedSentenceIndexes = ref<Set<number>>(new Set());
const answerRevealedAt = ref(0);
const elapsedSeconds = ref(0);
const phoneticMode = ref<'us' | 'uk'>('us');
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
const preloadedTtsMap = new Map<number, HTMLAudioElement>();
const typingFxPool: HTMLAudioElement[] = [];
const errorFx = new Audio('/sounds/error.mp3');
const rightFx = new Audio('/sounds/right.mp3');
const rowRef = ref<InstanceType<typeof WordInputRow> | null>(null);

const currentSentence = computed(() => sentences.value[sentenceIndex.value] || null);
const completedCount = computed(() => completedSentenceIndexes.value.size);
const progressPercent = computed(() => {
  const total = sentences.value.length;
  if (!total) return 0;
  if (summaryVisible.value) return 100;
  return (sentenceIndex.value / total) * 100;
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
  { label: '完成率', percent: completionRate.value, display: `${completionRate.value}%`, color: '#8b5cf6' },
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
  showAnswer.value = false;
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
  sentences.value = await getChapterSentences(id);
  await resolveLessonNavigation();
  resetPractice();
}

function playSentence() {
  if (!currentSentence.value || !audioUnlocked.value) return;
  const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const ttsUrl = `${apiBase}/tts?text=${encodeURIComponent(currentSentence.value.englishText)}`;
  const cached = preloadedTtsMap.get(sentenceIndex.value);
  if (cached) {
    audioPlayer = cached;
  } else {
    audioPlayer = new Audio(ttsUrl);
    audioPlayer.preload = 'auto';
  }
  audioPlayer.pause();
  audioPlayer.currentTime = 0;
  void audioPlayer.play().catch(() => {
    // If browser blocks unexpectedly, user can manually retry by clicking play hint button.
  });
}

function replaySentence() {
  manualReplayCount.value += 1;
  playSentence();
}

function preloadSentenceTts(index: number) {
  if (!audioUnlocked.value) return;
  const sentence = sentences.value[index];
  if (!sentence) return;
  if (preloadedTtsMap.has(index)) return;
  const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const ttsUrl = `${apiBase}/tts?text=${encodeURIComponent(sentence.englishText)}`;
  const preloadAudio = new Audio(ttsUrl);
  preloadAudio.preload = 'auto';
  preloadAudio.load();
  preloadedTtsMap.set(index, preloadAudio);
}

function startPracticeAudio() {
  audioUnlocked.value = true;
  playSentence();
  preloadSentenceTts(sentenceIndex.value + 1);
  const focusIndex = Math.max(activeWordIndex.value, 0);
  nextTick(() => rowRef.value?.focusWord(focusIndex));
  setTimeout(() => rowRef.value?.focusWord(focusIndex), 0);
  setTimeout(() => rowRef.value?.focusWord(focusIndex), 120);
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
    wrongWordIndexes.value = wrongIndexes;
    currentStreak.value = 0;
    playErrorFx();
    const firstWrongIndex = wrongIndexes[0];
    activeWordIndex.value = firstWrongIndex;
    nextTick(() => rowRef.value?.focusWord(firstWrongIndex));
    return;
  }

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
  const palette = ['#8b5cf6', '#64748b', '#22c55e', '#ef4444', '#eab308', '#0ea5e9'];
  return palette[index % palette.length];
}

watch(sentenceIndex, () => {
  resetForSentence();
  if (audioUnlocked.value) {
    playSentence();
    preloadSentenceTts(sentenceIndex.value + 1);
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
  if (timer) window.clearInterval(timer);
  if (audioPlayer) {
    audioPlayer.pause();
    audioPlayer = null;
  }
  preloadedTtsMap.clear();
  typingFxPool.length = 0;
});
</script>

<template>
  <main class="practice-screen">
    <header class="practice-topbar">
      <div class="topbar-left">
        <button class="ghost-btn" type="button" @click="$router.back()">☰</button>
        <strong>Chapter {{ chapterId }} Sentence Drill</strong>
        <span>({{ sentenceIndex + 1 }}/{{ sentences.length || 0 }})</span>
      </div>
      <div class="topbar-right">
        <strong>{{ score }}</strong>
        <span>⏱ {{ formatTime(elapsedSeconds) }}</span>
      </div>
    </header>
    <div class="top-progress">
      <div class="top-progress-bar" :style="{ width: `${progressPercent}%` }" />
    </div>

    <section v-if="currentSentence" class="practice-stage">
      <p v-if="!showAnswer" class="practice-hint">
        {{ currentSentence.chineseText || '根据发音输入英文句子' }}
      </p>
      <WordInputRow
        v-if="!showAnswer"
        ref="rowRef"
        v-model="inputWords"
        :words="words"
        :active-index="activeWordIndex"
        :wrong-indexes="wrongWordIndexes"
        @input-word="handleInputWord"
        @submit-word="checkWord"
        @space-word="handleSpaceWord"
        @backspace-empty="handleBackspaceEmpty"
        @activate-word="handleActivateWord"
      />
      <section v-if="showAnswer" class="answer-showcase">
        <div class="phonetic-switch">
          <button
            type="button"
            :class="['dialect-btn', { active: phoneticMode === 'us' }]"
            @click="phoneticMode = 'us'"
          >
            美式
          </button>
          <button
            type="button"
            :class="['dialect-btn', { active: phoneticMode === 'uk' }]"
            @click="phoneticMode = 'uk'"
          >
            英式
          </button>
        </div>
        <div class="answer-words">
          <article
            v-for="(token, idx) in answerTokens"
            :key="`${token.word}-${idx}`"
            class="answer-word-card"
          >
            <p v-if="getPhonetic(token.word)" class="answer-phonetic">/{{ getPhonetic(token.word) }}/</p>
            <p class="answer-word-line">
              <span>{{ token.word }}</span>
              <span v-if="token.punctuation">{{ token.punctuation }}</span>
            </p>
            <span class="answer-word-underline" :style="{ backgroundColor: answerColor(idx) }" />
            <span v-if="findWordMeta(token.word)?.pos" class="answer-pos">{{ findWordMeta(token.word)?.pos }}</span>
            <p v-if="findWordMeta(token.word)?.meaning" class="answer-meaning">
              {{ findWordMeta(token.word)?.meaning }}
            </p>
          </article>
        </div>
        <div class="answer-bottom">
          <p class="answer-chinese">{{ currentSentence.chineseText || '暂无中文释义' }}</p>
          <button type="button" class="answer-replay-btn" @click="replaySentence" title="朗读整句">
            🔊
          </button>
        </div>
      </section>
      <div v-if="!audioUnlocked" class="start-overlay">
        <button type="button" class="start-btn" @click="startPracticeAudio">开始练习</button>
        <p>点击后自动播放句子发音，后续切句会自动朗读</p>
      </div>
    </section>

    <section v-else class="practice-stage">
      <p>该章节暂无句子。</p>
    </section>

    <footer class="shortcut-bar">
      <button v-if="sentenceIndex > 0" type="button" class="hint-btn" @click="prevSentence">
        <kbd>←</kbd><span>上一句</span>
      </button>
      <button type="button" class="hint-btn" @click="replaySentence">
        <kbd>Ctrl</kbd><kbd>'</kbd><span>播放发音</span>
      </button>
      <button type="button" class="hint-btn" @click="checkWord(activeWordIndex)">
        <kbd>Enter</kbd><span>检查整句</span>
      </button>
      <button type="button" class="hint-btn">
        <kbd>Space</kbd><span>跳到下一词 / 末词校验</span>
      </button>
      <button type="button" class="hint-btn">
        <kbd>Backspace</kbd><span>空词回上一词</span>
      </button>
      <button v-if="sentenceIndex < sentences.length - 1" type="button" class="hint-btn" @click="nextSentence">
        <kbd>→</kbd><span>下一句</span>
      </button>
    </footer>

    <button
      v-if="sentenceIndex < sentences.length - 1"
      class="next-fab"
      type="button"
      :disabled="!showAnswer"
      @click="nextSentence"
    >
      ›
    </button>

    <div v-if="summaryVisible" class="summary-mask">
      <section class="summary-modal">
        <header class="summary-head">
          <h2>练习结算</h2>
          <div class="summary-links">
            <button type="button" @click="router.push('/')">回到首页</button>
            <button type="button" @click="router.back()">课程列表</button>
          </div>
        </header>

        <section class="summary-grade">
          <div class="grade-left">
            <strong>{{ gradeLetter }}</strong>
            <span>/ {{ score }} 分</span>
          </div>
          <div class="grade-right">
            <div><strong>{{ completedCount }}</strong><span>完成</span></div>
            <div><strong>{{ firstHitSentenceIndexes.size }}</strong><span>一次命中</span></div>
            <div><strong>{{ skippedCount }}</strong><span>跳过</span></div>
          </div>
        </section>

        <section class="summary-stats">
          <article>
            <p>练习时长</p>
            <strong>{{ formatTime(elapsedSeconds) }}</strong>
          </article>
          <article>
            <p>答题次数</p>
            <strong>{{ totalChecks }}</strong>
          </article>
          <article>
            <p>最大连击</p>
            <strong>{{ maxStreak }}</strong>
          </article>
        </section>

        <section class="summary-analysis">
          <h3>数据分析</h3>
          <div class="analysis-grid">
            <article
              v-for="item in ringMetrics"
              :key="item.label"
              class="ring-card"
            >
              <div
                class="ring-progress"
                :style="{
                  '--percent': String(item.percent),
                  '--ring-color': item.color,
                }"
              >
                <strong>{{ item.display }}</strong>
              </div>
              <span>{{ item.label }}</span>
            </article>
            <article class="ring-card ring-text">
              <div class="ring-progress ring-progress-muted">
                <strong>{{ averageSecondsPerSentence }}秒</strong>
              </div>
              <span>平均用时</span>
            </article>
          </div>
        </section>

        <footer class="summary-actions">
          <button type="button" class="ghost" :disabled="!prevChapterId" @click="goPrevLesson">上一课</button>
          <button type="button" class="primary" @click="resetPractice">再来一次</button>
          <button type="button" class="ghost" :disabled="!nextChapterId" @click="goNextLesson">下一课</button>
        </footer>
      </section>
    </div>
  </main>
</template>

<style scoped>
.practice-screen {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  padding: 16px 24px 28px;
  background: radial-gradient(circle at 15% 18%, #fbfcff 0%, #f2f4f8 38%, #eceff4 100%);
}

.practice-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: #111827;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ghost-btn {
  border: 0;
  background: transparent;
  color: #111827;
  font-size: 22px;
  line-height: 1;
  padding: 4px 6px;
  border-radius: 8px;
  cursor: pointer;
}

.topbar-left strong {
  font-size: clamp(16px, 1.8vw, 26px);
  letter-spacing: -0.4px;
}

.topbar-left span {
  color: #6b7280;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 12px;
  color: #6b7280;
  font-size: clamp(14px, 1.4vw, 20px);
}

.topbar-right strong {
  color: #374151;
}

.top-progress {
  margin-top: 12px;
  height: 6px;
  border-radius: 999px;
  background: #d1d5db;
  overflow: hidden;
}

.top-progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #8b5cf6, #7c3aed);
  transition: width 0.35s ease;
}

.practice-stage {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  gap: 22px;
  position: relative;
}

.practice-hint {
  margin: 0;
  color: #111827;
  font-size: clamp(16px, 2vw, 28px);
  font-weight: 600;
}

.answer-showcase {
  margin-top: 6px;
  width: min(980px, 100%);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.7);
  padding: 14px 16px 14px;
  display: grid;
  gap: 12px;
}

.phonetic-switch {
  display: flex;
  justify-content: center;
  gap: 8px;
}

.dialect-btn {
  border: 1px solid #d4d4d8;
  background: #f8fafc;
  color: #334155;
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 13px;
  cursor: pointer;
}

.dialect-btn.active {
  background: #ede9fe;
  border-color: #c4b5fd;
  color: #6d28d9;
  font-weight: 600;
}

.answer-words {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px 14px;
}

.answer-word-card {
  display: grid;
  justify-items: center;
  gap: 7px;
}

.answer-phonetic {
  margin: 0;
  padding: 3px 10px;
  border-radius: 8px;
  background: #f3f4f6;
  color: #6b7280;
  font-size: clamp(12px, 1.2vw, 18px);
  line-height: 1;
}

.answer-word-line {
  margin: 0;
  font-size: clamp(26px, 3.6vw, 52px);
  font-weight: 700;
  color: #0f172a;
  line-height: 1.02;
  letter-spacing: -0.01em;
}

.answer-word-underline {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  min-width: 54px;
}

.answer-pos {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #d1d5db;
  border-radius: 999px;
  min-height: 30px;
  padding: 0 10px;
  color: #4b5563;
  background: #f8fafc;
  font-size: clamp(12px, 1.2vw, 18px);
  font-weight: 600;
}

.answer-meaning {
  margin: 0;
  color: #475569;
  font-size: clamp(14px, 1.5vw, 22px);
  font-weight: 600;
}

.answer-chinese {
  margin: 2px 0 0;
  text-align: center;
  color: #475569;
  font-size: clamp(20px, 2.2vw, 34px);
  font-weight: 600;
}

.answer-bottom {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 10px;
}

.answer-replay-btn {
  border: 1px solid #d6dbea;
  background: #f8fafc;
  color: #4b5563;
  border-radius: 999px;
  width: 32px;
  height: 32px;
  display: inline-grid;
  place-items: center;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.answer-replay-btn:hover {
  transform: translateY(-1px);
  border-color: #a5b4fc;
  color: #4338ca;
}


.start-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 10px;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(2px);
}

.start-btn {
  border: 0;
  border-radius: 12px;
  padding: 12px 24px;
  font-size: 18px;
  font-weight: 600;
  color: #ffffff;
  background: linear-gradient(125deg, #8b5cf6, #6d28d9);
  cursor: pointer;
}

.start-overlay p {
  margin: 0;
  color: #475569;
  font-size: 14px;
}

.shortcut-bar {
  display: flex;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 0 0;
}

.hint-btn {
  display: inline-flex;
  align-items: center;
  border: 1px solid #d7def0;
  background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
  border-radius: 12px;
  padding: 7px 11px;
  cursor: pointer;
  gap: 6px;
  color: #334155;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.hint-btn:hover {
  border-color: #b9c5e7;
  transform: translateY(-1px);
}

.hint-btn span {
  font-size: 13px;
  white-space: nowrap;
}

kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #c3ccde;
  background: #eef2f8;
  border-radius: 7px;
  padding: 2px 7px;
  font-size: 12px;
  line-height: 1.1;
}

.next-fab {
  position: fixed;
  right: 24px;
  bottom: 20px;
  width: 60px;
  height: 60px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(130deg, #8b5cf6, #6d28d9);
  color: white;
  font-size: 42px;
  line-height: 1;
  cursor: pointer;
}

.next-fab:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.summary-mask {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.52);
  display: grid;
  place-items: center;
  z-index: 60;
  padding: 14px;
}

.summary-modal {
  width: min(1240px, 100%);
  background: linear-gradient(180deg, #ffffff 0%, #fbfcff 100%);
  border-radius: 16px;
  border: 1px solid #dbe5f2;
  overflow: hidden;
  box-shadow: 0 30px 80px rgba(15, 23, 42, 0.28);
}

.summary-head {
  padding: 16px 20px;
  border-bottom: 1px solid #e8edf6;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background:
    radial-gradient(circle at 20% -30%, rgba(139, 92, 246, 0.15), transparent 40%),
    radial-gradient(circle at 100% 0%, rgba(59, 130, 246, 0.12), transparent 35%);
}

.summary-head h2 {
  margin: 0;
  font-size: 32px;
  color: #0f172a;
}

.summary-links {
  display: flex;
  gap: 8px;
}

.summary-links button {
  border: 1px solid #d1d5db;
  background: #f8fafc;
  border-radius: 8px;
  padding: 7px 11px;
  cursor: pointer;
  color: #374151;
}

.summary-grade {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px;
  border-bottom: 1px solid #e8edf6;
}

.grade-left {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.grade-left strong {
  font-size: 88px;
  color: #3b82f6;
  line-height: 1;
}

.grade-left span {
  color: #111827;
  font-size: 58px;
  font-weight: 700;
}

.grade-right {
  display: flex;
  gap: 18px;
}

.grade-right div {
  display: grid;
  justify-items: center;
}

.grade-right strong {
  font-size: 52px;
  line-height: 1;
  color: #0f172a;
}

.grade-right span {
  color: #6b7280;
}

.summary-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border-bottom: 1px solid #e8edf6;
}

.summary-stats article {
  padding: 16px 10px;
  text-align: center;
  border-right: 1px solid #e8edf6;
}

.summary-stats article:last-child {
  border-right: 0;
}

.summary-stats p {
  margin: 0;
  color: #6b7280;
  font-size: 24px;
}

.summary-stats strong {
  display: block;
  margin-top: 6px;
  font-size: 44px;
  color: #111827;
}

.summary-analysis {
  padding: 18px 20px 20px;
}

.summary-analysis h3 {
  margin: 0 0 14px;
  color: #4b5563;
  font-size: 26px;
}

.analysis-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.ring-card {
  border: 1px solid #e4e9f3;
  border-radius: 14px;
  padding: 14px 10px 12px;
  text-align: center;
  background: linear-gradient(180deg, #ffffff 0%, #f8fafd 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9);
}

.ring-progress {
  --percent: 0;
  --ring-color: #8b5cf6;
  width: 114px;
  height: 114px;
  margin: 0 auto;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background:
    radial-gradient(closest-side, #ffffff 73%, transparent 74% 100%),
    conic-gradient(var(--ring-color) calc(var(--percent) * 1%), #e5e7eb 0);
  filter: drop-shadow(0 4px 10px rgba(15, 23, 42, 0.08));
}

.ring-progress strong {
  font-size: 24px;
  color: #111827;
}

.ring-card span {
  display: block;
  margin-top: 10px;
  color: #64748b;
  font-size: 16px;
  font-weight: 600;
}

.ring-text .ring-progress {
  background:
    radial-gradient(closest-side, #ffffff 73%, transparent 74% 100%),
    conic-gradient(#cbd5e1 100%, #e5e7eb 0);
}

.ring-text .ring-progress strong {
  font-size: 20px;
}

.summary-actions {
  border-top: 1px solid #e8edf6;
  padding: 14px 20px;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.summary-actions button {
  border-radius: 10px;
  padding: 10px 16px;
  cursor: pointer;
  font-size: 20px;
}

.summary-actions .ghost {
  border: 1px solid #d1d5db;
  background: #f8fafc;
  color: #374151;
}

.summary-actions .primary {
  border: 0;
  background: linear-gradient(125deg, #3b82f6, #2563eb);
  color: #fff;
}

@media (max-width: 900px) {
  .practice-screen {
    padding: 12px 12px 20px;
  }

  .topbar-left {
    gap: 8px;
  }

  .shortcut-bar {
    gap: 10px;
  }

  .next-fab {
    width: 52px;
    height: 52px;
    font-size: 34px;
  }

  .summary-head h2 {
    font-size: 24px;
  }

  .grade-left strong {
    font-size: 54px;
  }

  .grade-left span {
    font-size: 32px;
  }

  .grade-right strong {
    font-size: 26px;
  }

  .summary-stats p {
    font-size: 16px;
  }

  .summary-stats strong {
    font-size: 24px;
  }

  .summary-analysis h3 {
    font-size: 20px;
  }

  .analysis-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ring-progress {
    width: 92px;
    height: 92px;
  }

  .ring-progress strong {
    font-size: 20px;
  }

  .ring-card span {
    font-size: 14px;
  }

  .summary-actions button {
    font-size: 16px;
  }
}
</style>
