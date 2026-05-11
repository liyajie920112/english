<script setup lang="ts">
import { Icon } from '@iconify/vue';
import confetti from 'canvas-confetti';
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
  resetChapterProgress,
  submitSentenceFeedback,
  touchChapterProgress,
} from '../api/content';
import type {
  Chapter,
  ChapterProgress,
  LearningUnit,
  PracticeProgressTrackKey,
  PracticeMode,
  SentenceFeedbackPayload,
  Sentence,
  SentenceWordMeta,
} from '../api/types';
import WordInputRow from '../components/WordInputRow.vue';
import PracticeAnswerCard from '../components/PracticeAnswerCard.vue';
import PracticePuzzleRow from '../components/PracticePuzzleRow.vue';
import { useAuth } from '../composables/useAuth';
import { useFontPreference } from '../composables/useFontPreference';
import { usePracticeSettings, type PracticeAnswerDisplayStyle, type PracticePageTheme } from '../composables/usePracticeSettings';
import { usePronunciationPreference } from '../composables/usePronunciationPreference';
import { getTtsAudioUrl } from '../composables/useTtsCache';
import { resolvePosName, resolvePosUnderlineColor, resolveTagName } from '../config/linguistics';
import {
  readPracticeLaunch,
  readPracticeLaunchFromQuery,
  writePracticeLaunch,
  type PracticeLaunchOptions,
} from '../utils/practiceLaunch';

const route = useRoute();
const router = useRouter();
const { currentUser, appConfig } = useAuth();
const { fontFamily, setFontFamily } = useFontPreference();
const { practiceSettings, setPracticeSettings } = usePracticeSettings();
const { pronunciation, setPronunciationPreference } = usePronunciationPreference();
const chapterPublicId = computed(() => String(route.params.chapterPublicId || ''));
const practiceLaunch = ref<PracticeLaunchOptions>({});
const source = computed(() => (practiceLaunch.value.source === 'mine' ? 'mine' : 'market'));
const startMode = computed<'restart' | 'resume'>(() => (practiceLaunch.value.start === 'resume' ? 'resume' : 'restart'));
const practiceMode = computed<PracticeMode>(() => {
  const value = practiceLaunch.value.mode;
  return value === 'dictation' || value === 'listening' || value === 'translate' || value === 'puzzle' ? value : 'translate';
});
const segmentedPracticeEnabled = computed(() => practiceLaunch.value.segmented ?? practiceSettings.value.segmented);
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
const completedSentencePublicIds = ref<Set<string>>(new Set());
const answerRevealedAt = ref(0);
const elapsedSeconds = ref(0);
const answerPreviewVisible = ref(false);
const summaryVisible = ref(false);
const summaryShownAt = ref(0);
const exitPromptVisible = ref(false);
const pausePromptVisible = ref(false);
const pageInactivePaused = ref(false);
const settingsVisible = ref(false);
const resetPromptVisible = ref(false);
const sentenceFeedbackVisible = ref(false);
const modeSwitchPromptVisible = ref(false);
const pendingSwitchMode = ref<PracticeMode | null>(null);
const learningContentVisible = ref(false);
const practiceDataReady = ref(false);
const totalChecks = ref(0);
const manualReplayCount = ref(0);
const firstHitSentenceIndexes = ref<Set<number>>(new Set());
const sentenceTryMap = ref<Record<string, number>>({});
const skippedCount = ref(0);
const currentStreak = ref(0);
const maxStreak = ref(0);
const audioUnlocked = ref(false);
const lessonChapters = ref<Chapter[]>([]);
const navCoursePublicId = ref('');
const chapterCompletionReported = ref(false);
const puzzleError = ref(false);
const currentCourseTitle = ref('');
const feedbackSubmitting = ref(false);
const feedbackError = ref('');
const feedbackAckVisible = ref(false);
const feedbackAckText = ref('');
const sentenceFeedbackForm = ref<Pick<SentenceFeedbackPayload, 'message'>>({
  message: '',
});
const answerCardRef = ref<InstanceType<typeof PracticeAnswerCard> | null>(null);
const chapterProgress = ref<ChapterProgress | null>(null);
const reviewRecordedSentenceIds = ref<Set<string>>(new Set());
let audioPlayer: HTMLAudioElement | null = null;
let currentTtsObjectUrl: string | null = null;
let timer: number | undefined;
let puzzleRevealTimer: number | undefined;
let lastPersistedElapsedSeconds = 0;
let lastPersistedCheckpointKey = '';
let isPersistingProgress = false;
let pendingProgressPersist = false;
const typingFxPool: HTMLAudioElement[] = [];
const errorFx = new Audio('/sounds/error.mp3');
const rightFx = new Audio('/sounds/right.mp3');
const finishFx = new Audio('/sounds/practice-finish.mp3');
const rowRef = ref<InstanceType<typeof WordInputRow> | null>(null);
const practiceStageRef = ref<HTMLElement | null>(null);
const summaryModalRef = ref<HTMLElement | null>(null);
const settingsMenuRef = ref<HTMLElement | null>(null);
const settingsButtonRef = ref<HTMLButtonElement | null>(null);
let playRequestId = 0;
const prefersReducedMotion = ref(false);
let reducedMotionMediaQuery: MediaQueryList | null = null;
let handleReducedMotionChange: ((event: MediaQueryListEvent) => void) | null = null;

const ttsPlaybackOptions = computed(() => ({
  voice: pronunciation.value.ttsVoice,
  rate: pronunciation.value.ttsRate,
  volume: pronunciation.value.ttsVolume,
}));
const answerDisplayStyle = computed(() => practiceSettings.value.answerDisplayStyle);
const practicePageTheme = computed(() => practiceSettings.value.theme);
const practiceThemeClass = computed(() => {
  const classMap: Record<PracticePageTheme, string> = {
    light: 'practice-theme-light',
    dark: 'practice-theme-dark',
    lightEyeCare: 'practice-theme-light-eye',
    darkEyeCare: 'practice-theme-dark-eye',
  };
  return classMap[practicePageTheme.value];
});
const rootThemeSnapshot = {
  theme: '',
  mode: '',
};
function resolveRootThemeForPractice(theme: PracticePageTheme): 'light' | 'dark' {
  return theme === 'dark' || theme === 'darkEyeCare' ? 'dark' : 'light';
}
function applyPracticeScopedRootTheme() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const resolved = resolveRootThemeForPractice(practicePageTheme.value);
  root.setAttribute('data-theme', resolved);
  root.setAttribute('data-theme-mode', resolved);
}
function restoreRootThemeFromSnapshot() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (rootThemeSnapshot.theme) root.setAttribute('data-theme', rootThemeSnapshot.theme);
  else root.removeAttribute('data-theme');
  if (rootThemeSnapshot.mode) root.setAttribute('data-theme-mode', rootThemeSnapshot.mode);
  else root.removeAttribute('data-theme-mode');
}
const autoPlayCount = computed(() => practiceSettings.value.autoPlayCount);
const correctReplayCount = computed(() => practiceSettings.value.correctReplayCount);
const freeDailyQuotaMinutes = computed(() => Math.max(0, Math.floor((appConfig.value?.freeDailyQuotaSeconds ?? 1800) / 60)));
const pronunciationOptions = [
  { label: '美式女声', value: 'us_female', accent: '美式' },
  { label: '美式男声', value: 'us_male', accent: '美式' },
  { label: '儿童美式', value: 'us_child', accent: '美式' },
  { label: '英式女声', value: 'uk_female', accent: '英式' },
  { label: '英式男声', value: 'uk_male', accent: '英式' },
  { label: '儿童英式', value: 'uk_child', accent: '英式' },
] as const;
const answerDisplayStyleOptions: Array<{ label: string; value: PracticeAnswerDisplayStyle; description: string }> = [
  { label: '精简', value: 'compact', description: '只看英文和中文' },
  { label: '标准', value: 'standard', description: '显示音标和词性' },
  { label: '详细', value: 'detailed', description: '显示逐词和语法' },
];
const practiceThemeOptions: Array<{ label: string; value: PracticePageTheme; description: string }> = [
  { label: '亮色模式', value: 'light', description: '清爽明亮' },
  { label: '暗黑模式', value: 'dark', description: '夜间专注' },
  { label: '亮色护眼', value: 'lightEyeCare', description: '柔和暖底' },
  { label: '暗黑护眼', value: 'darkEyeCare', description: '低亮暖暗' },
];
const playCountOptions = [0, 1, 2, 3];
const lastPracticeModeStorageKey = 'english.practice.lastMode.v1';
function readLastPracticeMode(chapterId: string): PracticeMode | undefined {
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
function syncPracticeLaunchFromStorage() {
  const stored = readPracticeLaunch(chapterPublicId.value);
  const legacy = readPracticeLaunchFromQuery(route.query);
  const nextLaunch = stored || legacy;
  const fallbackMode = readLastPracticeMode(chapterPublicId.value);
  practiceLaunch.value = {
    coursePublicId: nextLaunch.coursePublicId,
    source: nextLaunch.source,
    start: nextLaunch.start,
    mode: nextLaunch.mode ?? fallbackMode,
    segmented: nextLaunch.segmented,
  };
  if (!stored && Object.values(nextLaunch).some((value) => value !== undefined && value !== false)) {
    writePracticeLaunch(chapterPublicId.value, practiceLaunch.value);
  }
}

function updatePracticeLaunchForChapter(chapter: string, overrides: PracticeLaunchOptions) {
  const nextLaunch: PracticeLaunchOptions = {
    coursePublicId: overrides.coursePublicId ?? (navCoursePublicId.value || practiceLaunch.value.coursePublicId),
    source: overrides.source ?? practiceLaunch.value.source ?? (source.value === 'mine' ? 'mine' : 'plaza'),
    start: overrides.start,
    mode: overrides.mode ?? practiceMode.value,
    segmented: overrides.segmented ?? segmentedPracticeEnabled.value,
  };
  writePracticeLaunch(chapter, nextLaunch);
  if (chapter === chapterPublicId.value) {
    practiceLaunch.value = nextLaunch;
  }
}
const canUseSegmentedPractice = computed(() => practiceMode.value === 'translate' || practiceMode.value === 'dictation');
type PracticeModeMenuItem = {
  key: 'translate' | 'listening' | 'puzzle';
  label: string;
  description: string;
  icon: string;
  mode?: PracticeMode;
  disabled?: boolean;
};

const practiceModeMenuItems: PracticeModeMenuItem[] = [
  {
    key: 'translate',
    label: '听写',
    description: '根据中文提示写英文',
    icon: 'solar:pen-2-linear',
    mode: 'translate' as PracticeMode,
  },
  {
    key: 'listening',
    label: '学习',
    description: '展示答案并跟读学习',
    icon: 'solar:book-2-linear',
    mode: 'listening' as PracticeMode,
  },
  {
    key: 'puzzle',
    label: '拼图',
    description: '点击词块拼出完整句子',
    icon: 'solar:widget-5-linear',
    mode: 'puzzle' as PracticeMode,
  },
] as const;
const currentPracticeModeMenuItem = computed(() => {
  if (practiceMode.value === 'listening') return practiceModeMenuItems[1];
  if (practiceMode.value === 'puzzle') return practiceModeMenuItems[2];
  return practiceModeMenuItems[0];
});
function practiceModeLabel(mode: PracticeMode | null | undefined) {
  return practiceModeMenuItems.find((item) => item.mode === mode)?.label || '听写';
}
const pendingSwitchModeLabel = computed(() => practiceModeLabel(pendingSwitchMode.value));
const phoneticMode = computed<'us' | 'uk'>(() =>
  ttsPlaybackOptions.value.voice?.startsWith('uk_') || ttsPlaybackOptions.value.voice?.startsWith('en-GB-') ? 'uk' : 'us',
);
type PracticeItemType = 'sentence' | 'chunk' | 'phrase_word';

interface PracticeItem {
  key: string;
  sentencePublicId: string;
  chapterPublicId: string;
  type: PracticeItemType;
  stage: 'word' | 'phrase' | 'sentence';
  promptText: string;
  answerText: string;
  chineseText: string;
  sourceSentence: Sentence;
  wordMeta: SentenceWordMeta[];
  usPhonetic?: string;
  ukPhonetic?: string;
}

interface ReadyPromptSentenceItem {
  key: string;
  sentencePublicId: string;
  answerText: string;
}

interface SegmentedUnitCandidate {
  key: string;
  stage: 'word' | 'phrase';
  text: string;
  chineseText: string;
  order: number;
}

function canonicalizePracticeText(value: string) {
  return value
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!?]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const practiceItems = computed<PracticeItem[]>(() => {
  const items: PracticeItem[] = [];
  const segmentedEnabled =
    segmentedPracticeEnabled.value && (practiceMode.value === 'translate' || practiceMode.value === 'dictation');

  for (const sentence of sentences.value) {
    const normalizedUnits = (sentence.learningUnits || [])
      .filter((unit): unit is LearningUnit => !!unit && !!unit.stage && !!unit.text)
      .sort((a, b) => a.order - b.order);
    const fallbackUnit: LearningUnit = {
      id: `sentence-${sentence.publicId}-0`,
      stage: 'sentence',
      text: sentence.englishText,
      order: 0,
      chineseText: sentence.chineseText || '',
    };
    const sourceUnits = normalizedUnits.some((unit) => unit.stage === 'sentence') ? normalizedUnits : [fallbackUnit, ...normalizedUnits];
    const unitsToRender = segmentedEnabled
      ? buildSegmentedPracticeUnits(sourceUnits, sentence)
      : buildSentenceOnlyUnits(sourceUnits);

    for (const unit of unitsToRender) {
      const answerText = (unit.text || '').trim();
      if (!answerText) continue;
      const lowercaseWords = answerText
        .split(/\s+/)
        .map((word) => word.replace(/[.,!?]/g, '').toLowerCase())
        .filter(Boolean);
      const unitWordMeta = (sentence.wordMeta || []).filter((item) =>
        lowercaseWords.includes(item.word.trim().toLowerCase()),
      );
      items.push({
        key: `${sentence.publicId}-${unit.stage}-${unit.order}`,
        sentencePublicId: sentence.publicId,
        chapterPublicId: sentence.chapterPublicId,
        type: toPracticeUnitType(unit),
        stage: unit.stage,
        promptText: answerText,
        answerText,
        chineseText: unit.chineseText?.trim() || sentence.chineseText || '',
        sourceSentence: sentence,
        wordMeta: unitWordMeta.length ? unitWordMeta : sentence.wordMeta || [],
        usPhonetic: unit.usPhonetic || undefined,
        ukPhonetic: unit.ukPhonetic || undefined,
      });
    }
  }

  return items;
});

function toPracticeUnitType(unit: LearningUnit): PracticeItemType {
  if (unit.stage === 'sentence') return 'sentence';
  if (unit.stage === 'word') return 'phrase_word';
  return 'chunk';
}

function buildSentenceOnlyUnits(sourceUnits: LearningUnit[]) {
  const sentenceUnits = sourceUnits.filter((unit) => unit.stage === 'sentence');
  const dedupedUnits: LearningUnit[] = [];
  const seenByCanonical = new Map<string, number>();

  for (const unit of sentenceUnits) {
    const canonical = canonicalizePracticeText(unit.text || '');
    if (!canonical) continue;

    const existingIndex = seenByCanonical.get(canonical);
    if (existingIndex === undefined) {
      dedupedUnits.push(unit);
      seenByCanonical.set(canonical, dedupedUnits.length - 1);
      continue;
    }

    const existingUnit = dedupedUnits[existingIndex];
    if (unit.stage === 'sentence' && existingUnit.stage !== 'sentence') {
      dedupedUnits[existingIndex] = unit;
    }
  }

  return dedupedUnits;
}

function buildSegmentedPracticeUnits(sourceUnits: LearningUnit[], sentence: Sentence): LearningUnit[] {
  const dedupeMap = new Set<string>();
  const segmentedCandidates: SegmentedUnitCandidate[] = [];
  const sentenceUnits = buildSentenceOnlyUnits(sourceUnits);
  const sentenceCanonicalSet = new Set(
    sentenceUnits
      .map((unit) => canonicalizePracticeText(unit.text || ''))
      .filter(Boolean),
  );

  for (const unit of sourceUnits) {
    const answerText = (unit.text || '').trim();
    if (!answerText || unit.stage === 'sentence') continue;

    const normalizedAnswer = answerText.replace(/\s+/g, ' ').trim();
    const stage: 'word' | 'phrase' = unit.stage === 'word' ? 'word' : 'phrase';
    const candidate: SegmentedUnitCandidate = {
      key: `${unit.stage}-${unit.order}-${normalizedAnswer}`,
      stage,
      text: normalizedAnswer,
      chineseText: unit.chineseText?.trim() || sentence.chineseText || '',
      order: unit.order,
    };

    const normalizedTextCanonical = canonicalizePracticeText(candidate.text);
    if (!normalizedTextCanonical) continue;
    // 拆分练习中，若语块与整句文本等价，则只保留整句，避免重复练习。
    if (sentenceCanonicalSet.has(normalizedTextCanonical)) continue;

    const canonical = `${stage}:${normalizedTextCanonical}`;
    if (dedupeMap.has(canonical)) continue;
    dedupeMap.add(canonical);
    segmentedCandidates.push(candidate);
  }

  const sortedCandidates = [...segmentedCandidates].sort((a, b) => a.order - b.order || a.text.localeCompare(b.text));

  const learningUnits: LearningUnit[] = [
    ...sortedCandidates.map((candidate, index) => ({
      id: `seg-${candidate.stage}-${index}`,
      stage: candidate.stage,
      text: candidate.text,
      chineseText: candidate.chineseText,
      order: index,
    })),
    ...sentenceUnits,
  ];

  return learningUnits;
}

const currentPracticeItem = computed(() => practiceItems.value[practiceItemIndex.value] || null);
const currentSentence = computed(() => currentPracticeItem.value?.sourceSentence || null);
const completedCount = computed(() => completedSentenceIndexes.value.size);
const sessionCompletedSentenceCount = computed(() => {
  const sentenceIds = new Set<string>();
  completedSentenceIndexes.value.forEach((index) => {
    const sentencePublicId = practiceItems.value[index]?.sentencePublicId;
    if (sentencePublicId) sentenceIds.add(sentencePublicId);
  });
  return sentenceIds.size;
});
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
  const total = Math.max(sessionCompletedSentenceCount.value, 1);
  return Math.round(elapsedSeconds.value / total);
});
const completionRate = computed(() => {
  const total = sentences.value.length;
  if (!total) return 0;
  return Math.round((completedSentenceTotal.value / total) * 100);
});
const overallAccuracyRate = computed(() => {
  if (!totalChecks.value) return 0;
  return Math.round((completedSentenceTotal.value / totalChecks.value) * 100);
});
const replayRate = computed(() => {
  const base = completedCount.value + manualReplayCount.value;
  if (!base) return 0;
  return Math.round((manualReplayCount.value / base) * 100);
});
const ringMetrics = computed(() => [
  { label: '完成率', percent: completionRate.value, display: `${completionRate.value}%`, color: '#0075de' },
  { label: '一次命中率', percent: firstHitRate.value, display: `${firstHitRate.value}%`, color: '#2a9d99' },
  { label: '整体正确率', percent: overallAccuracyRate.value, display: `${overallAccuracyRate.value}%`, color: '#1aae39' },
  { label: '重听占比', percent: replayRate.value, display: `${replayRate.value}%`, color: '#dd5b00' },
]);
const SUMMARY_RING_RADIUS = 42;
const SUMMARY_RING_CIRCUMFERENCE = 2 * Math.PI * SUMMARY_RING_RADIUS;

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function summaryRingPercent(item: { label: string; percent: number }) {
  if (item.label === '完成率') return clampPercent(completionRate.value);
  return clampPercent(item.percent);
}

function ringStrokeDasharray(percent: number) {
  const normalized = clampPercent(percent);
  const progressLength = (SUMMARY_RING_CIRCUMFERENCE * normalized) / 100;
  return `${progressLength} ${SUMMARY_RING_CIRCUMFERENCE}`;
}
const gradeLetter = computed(() => {
  if (completedSentenceTotal.value === sentences.value.length && firstHitRate.value >= 80) return 'S';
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
    const hideWordMeaning = currentPracticeItem.value?.stage === 'word';
    return {
      word: token.word,
      punctuation: token.punctuation,
      phonetic: getPhonetic(token.word),
      pos: resolvePosName(meta?.pos) || resolveTagName(meta?.tag) || '',
      meaning: hideWordMeaning ? '' : meta?.meaning || '',
      underlineColor: resolvePosUnderlineColor(meta?.pos),
    };
  }),
);
const overallPhonetic = computed(() => {
  return '';
});

const displayChineseHint = computed(() => {
  if (!currentPracticeItem.value) return '';
  return currentPracticeItem.value.chineseText || currentSentence.value?.chineseText || '根据发音输入英文内容';
});

const answerCardChineseText = computed(() => {
  if (!currentPracticeItem.value) return currentSentence.value?.chineseText || '暂无中文释义';
  return currentPracticeItem.value.chineseText || currentSentence.value?.chineseText || '暂无中文释义';
});
const answerCardGrammarUnits = computed(() => {
  if (currentPracticeItem.value?.stage !== 'sentence') return [];
  return currentSentence.value?.grammarUnits || [];
});
const answerCardSentenceText = computed(() => currentPracticeItem.value?.answerText || currentSentence.value?.englishText || '');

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
const isPuzzleMode = computed(() => practiceMode.value === 'puzzle');
function normalizePuzzleToken(raw: string) {
  const normalizedQuote = raw.replace(/[’‘]/g, "'");
  const stripped = normalizedQuote.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
  return stripped.trim();
}
const puzzleTokens = computed(() =>
  currentPracticeItem.value
    ? currentPracticeItem.value.answerText
        .split(/\s+/)
        .map((text) => normalizePuzzleToken(text))
        .filter(Boolean)
        .map((text, index) => ({ id: index, text }))
    : [],
);
const puzzleAvailableTokenIds = ref<number[]>([]);
const puzzleSelectedTokenIds = ref<number[]>([]);
const puzzleShuffledTokenIds = ref<number[]>([]);
const puzzleSelectedTokens = computed(() => {
  const map = new Map(puzzleTokens.value.map((item) => [item.id, item]));
  return puzzleSelectedTokenIds.value.map((id) => map.get(id)).filter(Boolean) as Array<{ id: number; text: string }>;
});
const puzzleAvailableTokens = computed(() => {
  const map = new Map(puzzleTokens.value.map((item) => [item.id, item]));
  return puzzleAvailableTokenIds.value.map((id) => map.get(id)).filter(Boolean) as Array<{ id: number; text: string }>;
});
const currentChapterPos = computed(() => lessonChapters.value.findIndex((chapter) => chapter.publicId === chapterPublicId.value));
const prevChapterPublicId = computed(() => {
  const pos = currentChapterPos.value;
  if (pos <= 0) return null;
  return lessonChapters.value[pos - 1]?.publicId ?? null;
});
const nextChapterPublicId = computed(() => {
  const pos = currentChapterPos.value;
  if (pos < 0 || pos >= lessonChapters.value.length - 1) return null;
  return lessonChapters.value[pos + 1]?.publicId ?? null;
});
const showCorrectionRow = computed(() => forcedRevealMistakes.value && wrongWordIndexes.value.length > 0);
function modeCheckpointIndexFor(
  progress: ChapterProgress | null | undefined,
  currentMode: PracticeMode,
  _segmented: boolean,
) {
  if (!progress) return 0;
  if (currentMode === 'translate') {
    return progress.translatePracticeItemIndex || 0;
  }
  if (currentMode === 'dictation') {
    return progress.dictationPracticeItemIndex || 0;
  }
  if (currentMode === 'puzzle') {
    return progress.puzzlePracticeItemIndex || 0;
  }
  return progress.listeningPracticeItemIndex || 0;
}

function progressTrackKeyFor(currentMode: PracticeMode, _segmented: boolean): PracticeProgressTrackKey {
  if (currentMode === 'translate') return 'translate';
  if (currentMode === 'dictation') return 'dictation';
  if (currentMode === 'puzzle') return 'puzzle';
  return 'listening';
}

function modeCheckpointIndex(progress: ChapterProgress | null | undefined, currentMode: PracticeMode) {
  return modeCheckpointIndexFor(progress, currentMode, segmentedPracticeEnabled.value);
}
const currentProgressTrackKey = computed(() => progressTrackKeyFor(practiceMode.value, segmentedPracticeEnabled.value));
const completedSentenceTotal = computed(() => {
  if (!sentences.value.length) return 0;
  const validSentenceIds = new Set(sentences.value.map((sentence) => sentence.publicId));
  return Array.from(completedSentencePublicIds.value).filter((sentencePublicId) => validSentenceIds.has(sentencePublicId)).length;
});
const firstUnfinishedSentenceIndex = computed(() => {
  const index = sentences.value.findIndex((sentence) => !completedSentencePublicIds.value.has(sentence.publicId));
  return index >= 0 ? index : 0;
});
const hasCompletedAllSentences = computed(
  () => sentences.value.length > 0 && completedSentenceTotal.value >= sentences.value.length,
);
const firstUnfinishedPracticeItemIndex = computed(() => {
  if (!practiceItems.value.length || !sentences.value.length) return 0;
  if (hasCompletedAllSentences.value) return 0;
  const sentencePublicId = sentences.value[firstUnfinishedSentenceIndex.value]?.publicId;
  if (!sentencePublicId) return 0;
  const index = practiceItems.value.findIndex((item) => item.sentencePublicId === sentencePublicId);
  return index >= 0 ? index : 0;
});
const resumePracticeItemIndex = computed(() => {
  if (!chapterProgress.value || !practiceItems.value.length) return 0;
  if (segmentedPracticeEnabled.value && (practiceMode.value === 'translate' || practiceMode.value === 'dictation')) {
    return firstUnfinishedPracticeItemIndex.value;
  }
  if (completedSentenceTotal.value > 0) return firstUnfinishedPracticeItemIndex.value;
  return Math.min(
    Math.max(modeCheckpointIndex(chapterProgress.value, practiceMode.value), 0),
    practiceItems.value.length - 1,
  );
});
const canResumeFromCheckpoint = computed(() => {
  if (!chapterProgress.value) return false;
  if (!practiceItems.value.length) return false;
  if (completedSentenceTotal.value > 0) return true;
  const checkpointIndex = modeCheckpointIndex(chapterProgress.value, practiceMode.value);
  return checkpointIndex > 0 && checkpointIndex < practiceItems.value.length;
});
const currentChapter = computed(() => lessonChapters.value.find((chapter) => chapter.publicId === chapterPublicId.value) || null);
const currentSourceSentenceIndex = computed(() => {
  const sentencePublicId = currentSentence.value?.publicId;
  if (!sentencePublicId) return 0;
  const index = sentences.value.findIndex((sentence) => sentence.publicId === sentencePublicId);
  return index >= 0 ? index : 0;
});
const visibleReadyPromptItems = computed<ReadyPromptSentenceItem[]>(() =>
  sentences.value.map((sentence) => ({
    key: sentence.publicId,
    sentencePublicId: sentence.publicId,
    answerText: sentence.englishText,
  })),
);
function isReadyPromptItemCompleted(item: ReadyPromptSentenceItem) {
  return completedSentencePublicIds.value.has(item.sentencePublicId);
}
function isReadyPromptItemCurrent(index: number) {
  if (!audioUnlocked.value && canResumeFromCheckpoint.value && !hasCompletedAllSentences.value) {
    return index === firstUnfinishedSentenceIndex.value;
  }
  return index === currentSourceSentenceIndex.value;
}
const shouldAutoShowReadyPrompt = computed(() => !!currentSentence.value && !audioUnlocked.value);
const readyPromptVisible = computed(() => (practiceDataReady.value && shouldAutoShowReadyPrompt.value) || learningContentVisible.value);
const readyPromptHasProgress = computed(() => canResumeFromCheckpoint.value);
const readyPromptProgressText = computed(() => {
  if (!readyPromptHasProgress.value) return '';
  const total = sentences.value.length;
  if (hasCompletedAllSentences.value) return `本章节已完成 ${total}/${total} 句，可以重新练习巩固一遍。`;
  if (segmentedPracticeEnabled.value && (practiceMode.value === 'translate' || practiceMode.value === 'dictation')) {
    return `你已完成 ${completedSentenceTotal.value}/${total} 句，继续后将从第 ${firstUnfinishedSentenceIndex.value + 1} 句第 1 段开始。`;
  }
  if (completedSentenceTotal.value > 0) {
    return `你已完成 ${completedSentenceTotal.value}/${total} 句，继续后将从第 ${firstUnfinishedSentenceIndex.value + 1} 句开始。`;
  }
  return `上次停在第 ${resumePracticeItemIndex.value + 1} 题，可继续或重新开始。`;
});
const readyPromptPrimaryLabel = computed(() => {
  if (hasCompletedAllSentences.value) return '重新练习';
  return readyPromptHasProgress.value ? '继续练习' : '开始练习';
});
const segmentedStatusMeta = computed(() => {
  if (
    !segmentedPracticeEnabled.value ||
    (practiceMode.value !== 'translate' && practiceMode.value !== 'dictation')
  ) {
    return { visible: false, current: 0, total: 0, canSkip: false };
  }
  const currentItem = currentPracticeItem.value;
  if (!currentItem) return { visible: false, current: 0, total: 0, canSkip: false };
  const sentenceItems = practiceItems.value.filter((item) => item.sentencePublicId === currentItem.sentencePublicId);
  if (sentenceItems.length <= 1) return { visible: false, current: 0, total: 0, canSkip: false };
  if (currentItem.stage === 'sentence') return { visible: false, current: 0, total: 0, canSkip: false };
  const sentenceIndexes = practiceItems.value
    .map((item, index) => (item.sentencePublicId === currentItem.sentencePublicId ? index : -1))
    .filter((index) => index >= 0);
  const localIndex = Math.max(sentenceIndexes.indexOf(practiceItemIndex.value), 0);
  const current = localIndex + 1;
  const total = sentenceItems.length;
  const canSkip = current < total;
  return { visible: true, current, total, canSkip };
});
const ignoreCaseEnabled = computed(() => currentUser.value?.ignoreCase ?? true);
const ignorePersonNamesEnabled = computed(() => currentUser.value?.ignorePersonNames ?? false);
const autoShowAnswerAfter = computed(() => currentUser.value?.autoShowAnswerAfter ?? 3);
const autoAddReviewAfter = computed(() => currentUser.value?.autoAddReviewAfter ?? null);
const shouldShowChineseHint = computed(() => practiceMode.value === 'translate' || practiceMode.value === 'puzzle');
const isListeningMode = computed(() => practiceMode.value === 'listening');

function normalizeWord(value: string) {
  const sanitized = value
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!?]/g, '');
  return ignoreCaseEnabled.value ? sanitized.toLowerCase() : sanitized;
}

function isIgnoredPersonNameWord(token: string) {
  if (!ignorePersonNamesEnabled.value) return false;
  const meta = findWordMeta(token.replace(/[.,!?]+$/g, ''));
  return meta?.entType === 'PERSON';
}

function getIgnoredWordIndexes() {
  return words.value
    .map((word, index) => (isIgnoredPersonNameWord(word) ? index : -1))
    .filter((index) => index !== -1);
}

function getReadonlyWordIndexes() {
  return Array.from(new Set([...correctWordIndexes.value, ...getIgnoredWordIndexes()])).sort((a, b) => a - b);
}

function isSentenceCompletionPracticeItem(index: number) {
  const item = practiceItems.value[index];
  if (!item) return false;
  if (item.stage === 'sentence') return true;
  return !practiceItems.value.slice(index + 1).some((nextItem) => nextItem.sentencePublicId === item.sentencePublicId);
}

function markCurrentSentencePublicIdCompleted() {
  const sentencePublicId = currentPracticeItem.value?.sentencePublicId;
  if (!sentencePublicId || !isSentenceCompletionPracticeItem(practiceItemIndex.value)) return;
  if (completedSentencePublicIds.value.has(sentencePublicId)) return;
  const nextSet = new Set(completedSentencePublicIds.value);
  nextSet.add(sentencePublicId);
  completedSentencePublicIds.value = nextSet;
}

function markCurrentItemCompleted() {
  if (completedSentenceIndexes.value.has(practiceItemIndex.value)) return;

  const nextSet = new Set(completedSentenceIndexes.value);
  nextSet.add(practiceItemIndex.value);
  completedSentenceIndexes.value = nextSet;
  markCurrentSentencePublicIdCompleted();
  score.value = nextSet.size;
  solvedCurrentSentence.value = true;
  currentStreak.value += 1;
  maxStreak.value = Math.max(maxStreak.value, currentStreak.value);
  const stage = currentPracticeItem.value?.stage || 'sentence';
  void nextTick(() => {
    requestAnimationFrame(() => {
      triggerSuccessFireworks(stage);
    });
  });
}

function getCheckpointSnapshot() {
  if (!chapterPublicId.value) return null;
  const currentIndex = practiceItemIndex.value;
  const nextPracticeItemIndex =
    showAnswer.value && currentIndex < practiceItems.value.length - 1 ? currentIndex + 1 : currentIndex;
  const nextPracticeItem = practiceItems.value[nextPracticeItemIndex] || null;
  const nextSentenceIndex = nextPracticeItem
    ? Math.max(
        sentences.value.findIndex((sentence) => sentence.publicId === nextPracticeItem.sentencePublicId),
        0,
      )
    : currentSourceSentenceIndex.value;
  const checkpointKey = [
    chapterPublicId.value,
    practiceMode.value,
    segmentedPracticeEnabled.value ? 'segmented' : 'normal',
    nextSentenceIndex,
    nextPracticeItemIndex,
    Array.from(completedSentencePublicIds.value).sort().join(','),
  ].join(':');
  return {
    nextPracticeItemIndex,
    nextSentenceIndex,
    checkpointKey,
  };
}

function mergeChapterProgressCheckpoint(currentPracticeItemIndex: number, currentSentenceIndex: number) {
  const current = chapterProgress.value;
  if (!current) return;
  chapterProgress.value = {
    ...current,
    totalPracticeSeconds: elapsedSeconds.value,
    currentPracticeItemIndex,
    currentSentenceIndex,
    translatePracticeItemIndex:
      practiceMode.value === 'translate'
        ? currentPracticeItemIndex
        : current.translatePracticeItemIndex,
    dictationPracticeItemIndex:
      practiceMode.value === 'dictation'
        ? currentPracticeItemIndex
        : current.dictationPracticeItemIndex,
    puzzlePracticeItemIndex:
      practiceMode.value === 'puzzle'
        ? currentPracticeItemIndex
        : current.puzzlePracticeItemIndex,
    listeningPracticeItemIndex:
      practiceMode.value === 'listening' ? currentPracticeItemIndex : current.listeningPracticeItemIndex,
    completedSentencesByTrack: {
      ...(current.completedSentencesByTrack || {}),
      [currentProgressTrackKey.value]: Array.from(completedSentencePublicIds.value),
    },
    lastPracticedAt: new Date().toISOString(),
  };
}

async function persistPracticeProgress(options?: { force?: boolean }) {
  if (!audioUnlocked.value) return;
  if (summaryVisible.value) return;
  if (chapterCompletionReported.value) return;
  if (!chapterPublicId.value) return;

  const snapshot = getCheckpointSnapshot();
  if (!snapshot) return;
  const checkpointChanged = snapshot.checkpointKey !== lastPersistedCheckpointKey;
  if (!options?.force && !checkpointChanged) return;

  if (isPersistingProgress) {
    pendingProgressPersist = true;
    return;
  }

  isPersistingProgress = true;
  try {
    await touchChapterProgress(
      chapterPublicId.value,
      practiceMode.value,
      elapsedSeconds.value,
      snapshot.nextSentenceIndex,
      snapshot.nextPracticeItemIndex,
      false,
      Array.from(completedSentencePublicIds.value),
    );
    lastPersistedElapsedSeconds = elapsedSeconds.value;
    lastPersistedCheckpointKey = snapshot.checkpointKey;
    mergeChapterProgressCheckpoint(snapshot.nextPracticeItemIndex, snapshot.nextSentenceIndex);
  } catch {
    // Ignore persistence failures; the next autosave/exit save will retry.
  } finally {
    isPersistingProgress = false;
    if (pendingProgressPersist) {
      pendingProgressPersist = false;
      void persistPracticeProgress(options);
    }
  }
}

async function reportChapterCompletionIfReady() {
  if (chapterCompletionReported.value) return;
  if (!hasCompletedAllSentences.value) {
    await persistPracticeProgress({ force: true });
    return;
  }

  const snapshot = getCheckpointSnapshot();
  if (!snapshot) return;

  chapterCompletionReported.value = true;
  await reportChapterCompletion(
    chapterPublicId.value,
    practiceMode.value,
    elapsedSeconds.value,
    snapshot.nextSentenceIndex,
    snapshot.nextPracticeItemIndex,
    false,
    Array.from(completedSentencePublicIds.value),
  )
    .then(() => {
      lastPersistedElapsedSeconds = elapsedSeconds.value;
      lastPersistedCheckpointKey = snapshot.checkpointKey;
      if (chapterProgress.value) {
        chapterProgress.value = {
          ...chapterProgress.value,
          completionCount: chapterProgress.value.completionCount + 1,
          totalPracticeSeconds: elapsedSeconds.value,
          currentSentenceIndex: 0,
          currentPracticeItemIndex: 0,
          completedSentencesByTrack: {
            ...(chapterProgress.value.completedSentencesByTrack || {}),
            [currentProgressTrackKey.value]: Array.from(completedSentencePublicIds.value),
          },
          lastPracticedAt: new Date().toISOString(),
        };
      }
    })
    .catch(() => {
      chapterCompletionReported.value = false;
    });
}

function fireworkConfigForStage(stage: PracticeItem['stage']) {
  if (stage === 'word') {
    return { particleCount: 32, spread: 54, startVelocity: 36, scalar: 0.94, mainTicks: 38, tailTicks: 34 };
  }
  if (stage === 'phrase') {
    return { particleCount: 46, spread: 62, startVelocity: 40, scalar: 1.0, mainTicks: 42, tailTicks: 36 };
  }
  return { particleCount: 72, spread: 74, startVelocity: 46, scalar: 1.06, mainTicks: 48, tailTicks: 40 };
}

function getPracticeFireworkOrigin() {
  return {
    x: 0.5,
    y: 0.5,
  };
}

function triggerSuccessFireworks(stage: PracticeItem['stage']) {
  if (prefersReducedMotion.value) return;
  const config = fireworkConfigForStage(stage);
  const origin = getPracticeFireworkOrigin();
  const colors = ['#0075de', '#62aef0', '#2a9d99', '#1aae39', '#dd5b00', '#ffffff'];
  void confetti({
    particleCount: config.particleCount,
    spread: config.spread,
    startVelocity: config.startVelocity,
    scalar: config.scalar,
    ticks: config.mainTicks,
    gravity: 1.02,
    drift: (Math.random() - 0.5) * 0.4,
    angle: 90,
    origin,
    colors,
    shapes: ['square', 'circle'],
    disableForReducedMotion: true,
  });
  void confetti({
    particleCount: Math.max(10, Math.round(config.particleCount * 0.22)),
    spread: config.spread + 18,
    startVelocity: config.startVelocity * 0.88,
    scalar: config.scalar * 0.82,
    ticks: config.tailTicks,
    gravity: 1.12,
    drift: (Math.random() - 0.5) * 0.55,
    angle: 90,
    origin: {
      x: origin.x + (Math.random() - 0.5) * 0.02,
      y: origin.y - 0.015,
    },
    colors,
    shapes: ['square', 'circle'],
    disableForReducedMotion: true,
  });
}

function playFinishFx() {
  finishFx.currentTime = 0;
  void finishFx.play().catch(() => {
    // ignore blocked play
  });
}

function getSummaryConfettiOrigins() {
  const fallbackY = 0.14;
  const fallbackLeftX = 0.22;
  const fallbackRightX = 0.78;
  const el = summaryModalRef.value;
  if (!el) {
    return {
      left: { x: fallbackLeftX, y: fallbackY },
      right: { x: fallbackRightX, y: fallbackY },
    };
  }

  const rect = el.getBoundingClientRect();
  const viewportWidth = window.innerWidth || 1;
  const viewportHeight = window.innerHeight || 1;
  const normalizedY = Math.min(Math.max((rect.top + 24) / viewportHeight, 0.08), 0.36);
  const leftX = Math.min(Math.max((rect.left + 28) / viewportWidth, 0.05), 0.95);
  const rightX = Math.min(Math.max((rect.right - 28) / viewportWidth, 0.05), 0.95);

  return {
    left: { x: leftX, y: normalizedY },
    right: { x: rightX, y: normalizedY },
  };
}

function triggerSummaryFireworks() {
  if (prefersReducedMotion.value) return;
  const origins = getSummaryConfettiOrigins();
  const colors = ['#0075de', '#62aef0', '#2a9d99', '#1aae39', '#dd5b00', '#ffffff'];
  void confetti({
    particleCount: 90,
    spread: 72,
    startVelocity: 44,
    scalar: 1.02,
    ticks: 68,
    gravity: 1.06,
    drift: 0.08,
    angle: 58,
    origin: origins.left,
    colors,
    shapes: ['square', 'circle'],
    disableForReducedMotion: true,
  });
  void confetti({
    particleCount: 90,
    spread: 72,
    startVelocity: 44,
    scalar: 1.02,
    ticks: 68,
    gravity: 1.06,
    drift: -0.08,
    angle: 122,
    origin: origins.right,
    colors,
    shapes: ['square', 'circle'],
    disableForReducedMotion: true,
  });
}

function triggerSummaryCelebration() {
  if (!audioUnlocked.value) return;
  playFinishFx();
  void nextTick(() => {
    requestAnimationFrame(() => {
      triggerSummaryFireworks();
    });
  });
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

async function maybeReportChapterCompletionForPassiveMode() {
  if (!isListeningMode.value && !isPuzzleMode.value) return;
  await reportChapterCompletionIfReady();
}

function firstEditableWordIndex() {
  for (let index = 0; index < words.value.length; index += 1) {
    if (!isIgnoredPersonNameWord(words.value[index])) return index;
  }
  return 0;
}

function shuffleTokenIds(ids: number[]) {
  const next = [...ids];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function initPuzzleState() {
  const ids = puzzleTokens.value.map((item) => item.id);
  puzzleShuffledTokenIds.value = shuffleTokenIds(ids);
  puzzleAvailableTokenIds.value = [...puzzleShuffledTokenIds.value];
  puzzleSelectedTokenIds.value = [];
  puzzleError.value = false;
}

function choosePuzzleToken(tokenId: number) {
  if (!audioUnlocked.value || showAnswer.value || !isPuzzleMode.value) return;
  if (!puzzleAvailableTokenIds.value.includes(tokenId)) return;
  if (puzzleSelectedTokenIds.value.includes(tokenId)) return;
  playKeyTapFx();
  puzzleSelectedTokenIds.value = [...puzzleSelectedTokenIds.value, tokenId];
  puzzleError.value = false;
  if (puzzleSelectedTokenIds.value.length === puzzleTokens.value.length) {
    queueMicrotask(() => {
      submitPuzzleAnswer();
    });
  }
}

function unchoosePuzzleToken(tokenId: number) {
  if (!audioUnlocked.value || showAnswer.value || !isPuzzleMode.value) return;
  if (!puzzleSelectedTokenIds.value.includes(tokenId)) return;
  puzzleSelectedTokenIds.value = puzzleSelectedTokenIds.value.filter((id) => id !== tokenId);
  puzzleError.value = false;
}

function undoPuzzleStep() {
  if (!audioUnlocked.value || showAnswer.value || !isPuzzleMode.value) return;
  const lastId = puzzleSelectedTokenIds.value[puzzleSelectedTokenIds.value.length - 1];
  if (lastId === undefined) return;
  puzzleSelectedTokenIds.value = puzzleSelectedTokenIds.value.slice(0, -1);
  puzzleAvailableTokenIds.value = [lastId, ...puzzleAvailableTokenIds.value];
}

function clearPuzzleSelection() {
  if (!audioUnlocked.value || showAnswer.value || !isPuzzleMode.value) return;
  puzzleSelectedTokenIds.value = [];
  puzzleAvailableTokenIds.value = [...puzzleShuffledTokenIds.value];
  puzzleError.value = false;
}

function submitPuzzleAnswer() {
  if (!audioUnlocked.value || showAnswer.value || !isPuzzleMode.value) return;
  if (puzzleSelectedTokenIds.value.length !== puzzleTokens.value.length) return;
  totalChecks.value += 1;
  sentenceTryMap.value[practiceItemIndex.value] = (sentenceTryMap.value[practiceItemIndex.value] || 0) + 1;
  const selectedText = puzzleSelectedTokens.value.map((item) => item.text).join(' ');
  const targetText = currentPracticeItem.value?.answerText || '';
  if (canonicalizePracticeText(selectedText) !== canonicalizePracticeText(targetText)) {
    puzzleError.value = true;
    wrongShakeNonce.value += 1;
    currentStreak.value = 0;
    playErrorFx();
    return;
  }

  puzzleError.value = false;
  const solvedIndex = practiceItemIndex.value;
  if (puzzleRevealTimer) {
    window.clearTimeout(puzzleRevealTimer);
    puzzleRevealTimer = undefined;
  }
  puzzleRevealTimer = window.setTimeout(() => {
    puzzleRevealTimer = undefined;
    if (!isPuzzleMode.value || showAnswer.value || practiceItemIndex.value !== solvedIndex) return;
    showAnswer.value = true;
    answerPreviewVisible.value = false;
    answerRevealedAt.value = Date.now();
    if (!solvedCurrentSentence.value) {
      if ((sentenceTryMap.value[practiceItemIndex.value] || 0) === 1) {
        const nextFirstHitSet = new Set(firstHitSentenceIndexes.value);
        nextFirstHitSet.add(practiceItemIndex.value);
        firstHitSentenceIndexes.value = nextFirstHitSet;
      }
      markCurrentItemCompleted();
      playSuccessFx();
      playCorrectAnswerOnce();
      if (shouldPersistOnCurrentItemCompletion()) {
        void reportChapterCompletionIfReady();
      }
    }
  }, 800);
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
  if (puzzleRevealTimer) {
    window.clearTimeout(puzzleRevealTimer);
    puzzleRevealTimer = undefined;
  }
  inputWords.value = words.value.map((word, index) => (isIgnoredPersonNameWord(word) ? word : ''));
  activeWordIndex.value = firstEditableWordIndex();
  wrongWordIndexes.value = [];
  correctWordIndexes.value = [];
  showAnswer.value = false;
  forcedRevealMistakes.value = false;
  answerPreviewVisible.value = false;
  solvedCurrentSentence.value = false;
  puzzleError.value = false;
  if (isPuzzleMode.value) {
    initPuzzleState();
  }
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
  const persistedSeconds = chapterProgress.value?.totalPracticeSeconds ?? 0;
  elapsedSeconds.value = persistedSeconds;
  lastPersistedElapsedSeconds = persistedSeconds;
  lastPersistedCheckpointKey = '';
  pendingProgressPersist = false;
  isPersistingProgress = false;
  score.value = 0;
  summaryVisible.value = false;
  summaryShownAt.value = 0;
  chapterCompletionReported.value = false;
  reviewRecordedSentenceIds.value = new Set();
  resetForSentence();
}

function resetPracticeTimerForNewRound() {
  elapsedSeconds.value = 0;
  lastPersistedElapsedSeconds = 0;
  if (chapterProgress.value) {
    chapterProgress.value.totalPracticeSeconds = 0;
  }
}

function syncInitialSentenceIndex() {
  practiceItemIndex.value = startMode.value === 'resume' && canResumeFromCheckpoint.value ? resumePracticeItemIndex.value : 0;
}

function rememberLastPracticeMode() {
  if (typeof window === 'undefined' || !chapterPublicId.value) return;
  try {
    const raw = window.localStorage.getItem(lastPracticeModeStorageKey);
    const map = raw ? JSON.parse(raw) : {};
    map[chapterPublicId.value] = practiceMode.value;
    window.localStorage.setItem(lastPracticeModeStorageKey, JSON.stringify(map));
  } catch {
    // Ignore local preference persistence failures.
  }
}

function revokeCurrentTtsObjectUrl() {
  if (!currentTtsObjectUrl) return;
  if (currentTtsObjectUrl.startsWith('blob:')) {
    URL.revokeObjectURL(currentTtsObjectUrl);
  }
  currentTtsObjectUrl = null;
}

function resetAudioState(options?: { keepUnlocked?: boolean }) {
  playRequestId += 1;
  audioPlayer?.pause();
  audioPlayer = null;
  revokeCurrentTtsObjectUrl();
  if (!options?.keepUnlocked) {
    audioUnlocked.value = false;
  }
}

async function resolveLessonNavigation() {
  const launchCoursePublicId = practiceLaunch.value.coursePublicId;
  if (launchCoursePublicId) {
    navCoursePublicId.value = launchCoursePublicId;
    await addLearnedCourse(launchCoursePublicId).catch(() => undefined);
    const course = await getCourse(launchCoursePublicId);
    currentCourseTitle.value = course.title || '';
    lessonChapters.value = [...(course.chapters || [])].sort((a, b) => a.order - b.order || a.publicId.localeCompare(b.publicId));
    return;
  }

  const courses = await getCourses();
  const matchedCourse = courses.find((course) => (course.chapters || []).some((chapter) => chapter.publicId === chapterPublicId.value));
  if (!matchedCourse) {
    lessonChapters.value = [];
    navCoursePublicId.value = '';
    currentCourseTitle.value = '';
    return;
  }

  navCoursePublicId.value = matchedCourse.publicId;
  currentCourseTitle.value = matchedCourse.title || '';
  lessonChapters.value = [...(matchedCourse.chapters || [])].sort((a, b) => a.order - b.order || a.publicId.localeCompare(b.publicId));
}

async function loadCurrentChapterProgress() {
  const progressList = await getMyChapterProgress(navCoursePublicId.value || undefined).catch(() => []);
  chapterProgress.value = progressList.find((item) => item.chapterPublicId === chapterPublicId.value) || null;
  syncCompletedSentencePublicIdsFromProgress();
}

function syncCompletedSentencePublicIdsFromProgress() {
  const ids = chapterProgress.value?.completedSentencesByTrack?.[currentProgressTrackKey.value] || [];
  completedSentencePublicIds.value = new Set(ids);
}

function goPrevLesson() {
  if (!prevChapterPublicId.value) return;
  updatePracticeLaunchForChapter(prevChapterPublicId.value, { start: undefined });
  router.push({
    name: 'practice',
    params: { chapterPublicId: prevChapterPublicId.value },
  });
}

function goNextLesson() {
  if (!nextChapterPublicId.value) return;
  updatePracticeLaunchForChapter(nextChapterPublicId.value, { start: undefined });
  router.push({
    name: 'practice',
    params: { chapterPublicId: nextChapterPublicId.value },
  });
}

async function loadPracticeChapterData(publicId: string) {
  if (!publicId) return;
  practiceDataReady.value = false;
  resetAudioState();
  sentences.value = await getChapterSentences(publicId);
  await resolveLessonNavigation();
  await loadCurrentChapterProgress();
  resetPractice();
  syncInitialSentenceIndex();
  resetForSentence();
  practiceDataReady.value = true;
}

function waitForAudioEnd(audio: HTMLAudioElement) {
  return new Promise<void>((resolve) => {
    const cleanup = () => {
      audio.onended = null;
      audio.onerror = null;
      resolve();
    };
    audio.onended = cleanup;
    audio.onerror = cleanup;
  });
}

async function playSentence(options: { count?: number } = {}) {
  const count = Math.max(0, Math.min(3, Math.round(options.count ?? 1)));
  if (!currentPracticeItem.value || !audioUnlocked.value || count <= 0) return;
  const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const requestId = ++playRequestId;
  let audioUrl: string;
  try {
    audioUrl = await getTtsAudioUrl(apiBase, currentPracticeItem.value.answerText, ttsPlaybackOptions.value);
  } catch {
    return;
  }
  if (!audioUrl) return;
  if (requestId !== playRequestId) {
    if (audioUrl.startsWith('blob:')) {
      URL.revokeObjectURL(audioUrl);
    }
    return;
  }
  for (let index = 0; index < count; index += 1) {
    if (requestId !== playRequestId) return;
    revokeCurrentTtsObjectUrl();
    currentTtsObjectUrl = audioUrl;
    audioPlayer?.pause();
    audioPlayer = new Audio(audioUrl);
    audioPlayer.preload = 'auto';
    audioPlayer.playbackRate = Math.max(0.5, Math.min(2, ttsPlaybackOptions.value.rate || 1));
    audioPlayer.volume = Math.max(0, Math.min(1, (ttsPlaybackOptions.value.volume || 0) / 100));
    audioPlayer.pause();
    audioPlayer.currentTime = 0;
    const ended = waitForAudioEnd(audioPlayer);
    const played = await audioPlayer.play().then(() => true).catch(() => false);
    if (!played) return;
    await ended;
  }
}

function replaySentence() {
  manualReplayCount.value += 1;
  void playSentence();
}

function openExitPrompt() {
  audioPlayer?.pause();
  exitPromptVisible.value = true;
}

function closeExitPrompt() {
  exitPromptVisible.value = false;
  restoreTypingFocus();
}

function openPausePrompt() {
  if (!audioUnlocked.value || summaryVisible.value || pausePromptVisible.value) return;
  audioPlayer?.pause();
  pausePromptVisible.value = true;
}

function closePausePrompt() {
  pausePromptVisible.value = false;
  restoreTypingFocus();
}

function openSentenceFeedback() {
  feedbackError.value = '';
  sentenceFeedbackVisible.value = true;
}

function closeSentenceFeedback() {
  if (feedbackSubmitting.value) return;
  sentenceFeedbackVisible.value = false;
  restoreTypingFocus();
}

function resetSentenceFeedbackForm() {
  sentenceFeedbackForm.value = {
    message: '',
  };
}

function validateSentenceFeedback() {
  const sentence = currentSentence.value;
  const chapter = currentChapter.value;
  const message = sentenceFeedbackForm.value.message.trim();
  if (!sentence || !chapter || !navCoursePublicId.value) {
    return { ok: false as const, message: '当前句子信息不完整，暂时无法提交反馈' };
  }
  if (!message) {
    return { ok: false as const, message: '请填写问题说明' };
  }
  if (message.length > 120) {
    return { ok: false as const, message: '问题说明最多120个字符' };
  }
  return {
    ok: true as const,
    payload: {
      coursePublicId: navCoursePublicId.value,
      chapterPublicId: chapter.publicId,
      sentencePublicId: sentence.publicId,
      sentenceEnglish: sentence.englishText || '',
      sentenceChinese: sentence.chineseText || '',
      practiceMode: practiceMode.value,
      message,
    } satisfies SentenceFeedbackPayload,
  };
}

async function submitCurrentSentenceFeedback() {
  feedbackError.value = '';
  const validated = validateSentenceFeedback();
  if (!validated.ok) {
    feedbackError.value = validated.message;
    return;
  }
  feedbackSubmitting.value = true;
  try {
    await submitSentenceFeedback(validated.payload);
    sentenceFeedbackVisible.value = false;
    const displayName = currentUser.value?.name?.trim() || '同学';
    feedbackAckText.value = `${displayName}，我们已经收到你的反馈，会尽快核查并处理。`;
    feedbackAckVisible.value = true;
    resetSentenceFeedbackForm();
  } catch (error: any) {
    feedbackError.value = error?.message || '提交失败，请稍后重试';
  } finally {
    feedbackSubmitting.value = false;
  }
}

function closeFeedbackAck() {
  feedbackAckVisible.value = false;
  feedbackAckText.value = '';
  restoreTypingFocus();
}

function handlePageInactive() {
  if (document.visibilityState === 'hidden' || !document.hasFocus()) {
    if (!audioUnlocked.value || summaryVisible.value) return;
    audioPlayer?.pause();
    pageInactivePaused.value = true;
    return;
  }
  pageInactivePaused.value = false;
}

function handlePageActive() {
  if (document.visibilityState === 'hidden') return;
  pageInactivePaused.value = false;
  restoreTypingFocus();
}

async function persistExitPracticeProgress() {
  if (!audioUnlocked.value) return;
  if (!chapterPublicId.value) return;
  if (summaryVisible.value) return;
  if (completedSentencePublicIds.value.size <= 0) return;
  const snapshot = getCheckpointSnapshot();
  if (!snapshot) return;
  try {
    await touchChapterProgress(
      chapterPublicId.value,
      practiceMode.value,
      lastPersistedElapsedSeconds,
      snapshot.nextSentenceIndex,
      snapshot.nextPracticeItemIndex,
      false,
      Array.from(completedSentencePublicIds.value),
    );
    lastPersistedCheckpointKey = snapshot.checkpointKey;
    mergeChapterProgressCheckpoint(snapshot.nextPracticeItemIndex, snapshot.nextSentenceIndex);
  } catch {
    // ignore exit persistence failure
  }
}

async function leaveToHome() {
  await persistExitPracticeProgress();
  exitPromptVisible.value = false;
  pausePromptVisible.value = false;
  router.replace({ name: 'HomeView' });
}

async function leaveToChapterList() {
  await persistExitPracticeProgress();
  exitPromptVisible.value = false;
  pausePromptVisible.value = false;
  if (navCoursePublicId.value) {
    router.replace({
      name: source.value === 'mine' ? 'course-mine' : 'course-plaza',
      params: { coursePublicId: navCoursePublicId.value },
    });
    return;
  }
  router.replace({ name: source.value === 'mine' ? 'mine' : 'plaza' });
}

function goCourseListFromSummary() {
  void leaveToChapterList();
}

function startPracticeAudio(mode: 'restart' | 'resume' = 'restart') {
  if (audioUnlocked.value) return;
  learningContentVisible.value = false;
  practiceItemIndex.value = mode === 'resume' && canResumeFromCheckpoint.value ? resumePracticeItemIndex.value : 0;
  resetForSentence();
  audioUnlocked.value = true;
  if (isListeningMode.value) {
    enterListeningModeItem();
  }
  void playSentence({ count: autoPlayCount.value });
  const focusIndex = Math.max(activeWordIndex.value, 0);
  nextTick(() => rowRef.value?.focusWord(focusIndex));
  setTimeout(() => rowRef.value?.focusWord(focusIndex), 0);
  setTimeout(() => rowRef.value?.focusWord(focusIndex), 120);
}

function toggleSettingsMenu() {
  settingsVisible.value = !settingsVisible.value;
  if (!settingsVisible.value) {
    restoreTypingFocus();
  }
}

function closeSettingsMenu() {
  if (!settingsVisible.value) return;
  settingsVisible.value = false;
  restoreTypingFocus();
}

function setAnswerDisplayStyle(value: PracticeAnswerDisplayStyle) {
  setPracticeSettings({ answerDisplayStyle: value });
}

function setPracticePageTheme(value: PracticePageTheme) {
  setPracticeSettings({ theme: value });
}

function setAutoPlayCount(value: number) {
  setPracticeSettings({ autoPlayCount: value });
}

function setCorrectReplayCount(value: number) {
  setPracticeSettings({ correctReplayCount: value });
}

function setSegmentedPracticePreference(nextValue: boolean) {
  setPracticeSettings({ segmented: nextValue });
  void toggleSegmentedPractice(nextValue);
}

function setTtsVoice(value: typeof pronunciation.value.ttsVoice) {
  setPronunciationPreference({ ttsVoice: value });
}

function setTtsVoiceFromEvent(event: Event) {
  const target = event.target as HTMLSelectElement | null;
  const option = pronunciationOptions.find((item) => item.value === target?.value);
  if (option) setTtsVoice(option.value);
}

function setTtsRate(event: Event) {
  const target = event.target as HTMLInputElement | null;
  setPronunciationPreference({ ttsRate: Number(target?.value || 1) });
}

function setTtsVolume(event: Event) {
  const target = event.target as HTMLInputElement | null;
  setPronunciationPreference({ ttsVolume: Number(target?.value || 100) });
}

function previewSettingsVoice() {
  void playSentence();
}

function handlePracticeSettingsSegmentedChange(event: Event) {
  const target = event.target as HTMLInputElement | null;
  setSegmentedPracticePreference(Boolean(target?.checked));
}

function openLearningContent() {
  learningContentVisible.value = true;
}

function closeLearningContent() {
  if (!audioUnlocked.value) {
    void startFromReadyPrompt(readyPromptHasProgress.value && !hasCompletedAllSentences.value ? 'resume' : startMode.value);
    return;
  }
  learningContentVisible.value = false;
  restoreTypingFocus();
}

async function startFromReadyPrompt(mode: 'restart' | 'resume') {
  const resolvedMode = hasCompletedAllSentences.value ? 'restart' : mode;
  if (resolvedMode === 'restart' && readyPromptHasProgress.value) {
    await resetChapterProgress(chapterPublicId.value, practiceMode.value, false).catch(() => undefined);
    completedSentencePublicIds.value = new Set();
    if (chapterProgress.value) {
      chapterProgress.value.completedSentencesByTrack = {
        ...(chapterProgress.value.completedSentencesByTrack || {}),
        [currentProgressTrackKey.value]: [],
      };
      chapterProgress.value.currentSentenceIndex = 0;
      chapterProgress.value.currentPracticeItemIndex = 0;
      if (practiceMode.value === 'translate') {
        chapterProgress.value.translatePracticeItemIndex = 0;
      } else if (practiceMode.value === 'dictation') {
        chapterProgress.value.dictationPracticeItemIndex = 0;
      } else if (practiceMode.value === 'puzzle') {
        chapterProgress.value.puzzlePracticeItemIndex = 0;
      } else {
        chapterProgress.value.listeningPracticeItemIndex = 0;
      }
    }
    resetPracticeTimerForNewRound();
  }
  startPracticeAudio(resolvedMode);
}

function requestPracticeModeSwitch(nextMode: PracticeMode) {
  if (nextMode === practiceMode.value) {
    restoreTypingFocus();
    return;
  }

  pendingSwitchMode.value = nextMode;
  modeSwitchPromptVisible.value = true;
}

function closeModeSwitchPrompt() {
  modeSwitchPromptVisible.value = false;
  pendingSwitchMode.value = null;
  restoreTypingFocus();
}

async function confirmPracticeModeSwitch() {
  const nextMode = pendingSwitchMode.value;
  if (!nextMode) return;

  const nextSegmented = nextMode === 'listening' || nextMode === 'puzzle' ? false : segmentedPracticeEnabled.value;
  await resetChapterProgress(chapterPublicId.value, nextMode, false).catch(() => undefined);
  if (chapterProgress.value) {
    if (nextMode === 'translate') {
      chapterProgress.value.translatePracticeItemIndex = 0;
    } else if (nextMode === 'dictation') {
      chapterProgress.value.dictationPracticeItemIndex = 0;
    } else if (nextMode === 'puzzle') {
      chapterProgress.value.puzzlePracticeItemIndex = 0;
    } else {
      chapterProgress.value.listeningPracticeItemIndex = 0;
    }
  }
  modeSwitchPromptVisible.value = false;
  pendingSwitchMode.value = null;
  learningContentVisible.value = false;
  updatePracticeLaunchForChapter(chapterPublicId.value, {
    start: 'restart',
    mode: nextMode,
    segmented: nextSegmented,
  });
  await router.replace({
    name: 'practice',
    params: { chapterPublicId: chapterPublicId.value },
  });
}

async function toggleSegmentedPractice(nextValue: boolean) {
  if (!canUseSegmentedPractice.value) return;
  const currentSentencePublicId = currentPracticeItem.value?.sentencePublicId || currentSentence.value?.publicId || '';
  setPracticeSettings({ segmented: nextValue });
  learningContentVisible.value = false;
  const nextCheckpointIndex = modeCheckpointIndexFor(chapterProgress.value, practiceMode.value, nextValue);
  updatePracticeLaunchForChapter(chapterPublicId.value, {
    start: nextCheckpointIndex > 0 ? 'resume' : 'restart',
    segmented: nextValue,
  });
  await nextTick();

  if (!currentSentencePublicId || !practiceItems.value.length) {
    resetForSentence();
    if (audioUnlocked.value) {
      if (isListeningMode.value) enterListeningModeItem();
      void playSentence({ count: autoPlayCount.value });
    }
    return;
  }

  let nextIndex = practiceItems.value.findIndex((item) => item.sentencePublicId === currentSentencePublicId);
  if (nextIndex < 0) nextIndex = 0;

  if (!nextValue) {
    const sentenceIndex = practiceItems.value.findIndex(
      (item) => item.sentencePublicId === currentSentencePublicId && item.stage === 'sentence',
    );
    if (sentenceIndex >= 0) nextIndex = sentenceIndex;
  }

  showAnswer.value = false;
  forcedRevealMistakes.value = false;
  answerPreviewVisible.value = false;
  solvedCurrentSentence.value = false;
  practiceItemIndex.value = nextIndex;
  resetForSentence();
  if (audioUnlocked.value) {
    if (isListeningMode.value) enterListeningModeItem();
    void playSentence({ count: autoPlayCount.value });
  }
}

function handleSegmentedToggleChange(event: Event) {
  const target = event.target as HTMLInputElement | null;
  void toggleSegmentedPractice(Boolean(target?.checked));
}

function openResetPrompt() {
  audioPlayer?.pause();
  resetPromptVisible.value = true;
}

function closeResetPrompt() {
  resetPromptVisible.value = false;
  restoreTypingFocus();
}

async function confirmResetProgress() {
  await resetChapterProgress(chapterPublicId.value, practiceMode.value, false).catch(() => undefined);
  completedSentencePublicIds.value = new Set();
  if (chapterProgress.value) {
    chapterProgress.value.completedSentencesByTrack = {
      ...(chapterProgress.value.completedSentencesByTrack || {}),
      [currentProgressTrackKey.value]: [],
    };
    chapterProgress.value.totalPracticeSeconds = 0;
    if (practiceMode.value === 'translate') {
      chapterProgress.value.translatePracticeItemIndex = 0;
    } else if (practiceMode.value === 'dictation') {
      chapterProgress.value.dictationPracticeItemIndex = 0;
    } else if (practiceMode.value === 'puzzle') {
      chapterProgress.value.puzzlePracticeItemIndex = 0;
    } else chapterProgress.value.listeningPracticeItemIndex = 0;
  }

  resetPromptVisible.value = false;
  learningContentVisible.value = false;
  resetPractice();
  elapsedSeconds.value = 0;
  lastPersistedElapsedSeconds = 0;
  syncInitialSentenceIndex();
  resetForSentence();
  updatePracticeLaunchForChapter(chapterPublicId.value, { start: 'restart' });
  await router.replace({
    name: 'practice',
    params: { chapterPublicId: chapterPublicId.value },
  });
}

function toggleAnswerPreview() {
  if (!audioUnlocked.value || !currentSentence.value || showAnswer.value) return;
  answerPreviewVisible.value = !answerPreviewVisible.value;
}

function restoreTypingFocus() {
  if (!audioUnlocked.value || showAnswer.value || summaryVisible.value) return;
  nextTick(() => rowRef.value?.focusWord(activeWordIndex.value));
}

function skipSegmentedPartsForCurrentSentence() {
  if (!segmentedStatusMeta.value.canSkip) return;
  const currentItem = currentPracticeItem.value;
  if (!currentItem) return;
  const targetIndex = [...practiceItems.value]
    .map((item, index) => ({ item, index }))
    .reverse()
    .find(({ item }) => item.sentencePublicId === currentItem.sentencePublicId && item.stage === 'sentence')?.index;
  if (targetIndex === undefined || targetIndex <= practiceItemIndex.value) return;
  showAnswer.value = false;
  forcedRevealMistakes.value = false;
  answerPreviewVisible.value = false;
  solvedCurrentSentence.value = false;
  practiceItemIndex.value = targetIndex;
  resetForSentence();
}

function shouldPersistOnCurrentItemCompletion() {
  if (practiceMode.value === 'listening') return false;
  if (practiceMode.value === 'puzzle') return true;
  if (!segmentedPracticeEnabled.value) return true;
  return isSentenceCompletionPracticeItem(practiceItemIndex.value);
}

function onGlobalPointerdown(event: PointerEvent) {
  if (summaryVisible.value || !audioUnlocked.value) return;

  const target = event.target as HTMLElement | null;
  const settingsToggle = target?.closest('[data-practice-settings-toggle="true"]');
  const settingsPanel = target?.closest('.practice-settings-menu');
  if (settingsVisible.value && !settingsToggle && !settingsPanel) {
    settingsVisible.value = false;
  }
  const answerPreviewToggle = target?.closest('[data-answer-preview-toggle="true"]');
  const answerPreviewPanel = target?.closest('.answer-preview-float');
  if (answerPreviewVisible.value && !answerPreviewToggle && !answerPreviewPanel) {
    answerPreviewVisible.value = false;
  }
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

function playCorrectAnswerOnce() {
  if (!audioUnlocked.value) return;
  if (isListeningMode.value) return;
  if (correctReplayCount.value <= 0) return;
  window.setTimeout(() => {
    void playSentence({ count: correctReplayCount.value });
  }, 120);
}

function playErrorFx() {
  errorFx.currentTime = 0;
  void errorFx.play().catch(() => {
    // ignore blocked play
  });
}

async function maybeRecordReviewSentence(wrongCount: number) {
  const sentencePublicId = currentPracticeItem.value?.sentencePublicId;
  const threshold = autoAddReviewAfter.value;
  if (!sentencePublicId || !threshold || wrongCount < threshold) return;
  if (reviewRecordedSentenceIds.value.has(sentencePublicId)) return;

  const next = new Set(reviewRecordedSentenceIds.value);
  next.add(sentencePublicId);
  reviewRecordedSentenceIds.value = next;

  try {
    await recordReviewSentence(sentencePublicId, wrongCount);
  } catch {
    const rollback = new Set(reviewRecordedSentenceIds.value);
    rollback.delete(sentencePublicId);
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
    if ((sentenceTryMap.value[practiceItemIndex.value] || 0) === 1) {
      const nextFirstHitSet = new Set(firstHitSentenceIndexes.value);
      nextFirstHitSet.add(practiceItemIndex.value);
      firstHitSentenceIndexes.value = nextFirstHitSet;
    }
    markCurrentItemCompleted();
    playSuccessFx();
    playCorrectAnswerOnce();
    if (shouldPersistOnCurrentItemCompletion()) {
      void reportChapterCompletionIfReady();
    }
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
    void maybeReportChapterCompletionForPassiveMode().finally(() => {
      summaryVisible.value = true;
      summaryShownAt.value = Date.now();
    });
    return;
  }
  if (practiceItemIndex.value < practiceItems.value.length - 1) {
    if ((isListeningMode.value || isPuzzleMode.value) && solvedCurrentSentence.value) {
      void reportChapterCompletionIfReady();
    }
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
  const hh = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatMinutesSeconds(seconds: number) {
  const safeSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainSeconds = safeSeconds % 60;
  if (minutes <= 0) return `${remainSeconds}秒`;
  return `${minutes}分${remainSeconds}秒`;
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

  if (pausePromptVisible.value) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePausePrompt();
    }
    return;
  }

  if (settingsVisible.value || modeSwitchPromptVisible.value || resetPromptVisible.value) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSettingsMenu();
      modeSwitchPromptVisible.value = false;
      pendingSwitchMode.value = null;
      resetPromptVisible.value = false;
      restoreTypingFocus();
    }
    return;
  }

  if (!audioUnlocked.value) {
    if (event.key === 'Enter') {
      event.preventDefault();
      void startFromReadyPrompt(readyPromptHasProgress.value && !hasCompletedAllSentences.value ? 'resume' : startMode.value);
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

  if (isPuzzleMode.value && !showAnswer.value) {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitPuzzleAnswer();
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      undoPuzzleStep();
      return;
    }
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

watch(practiceItemIndex, () => {
  resetForSentence();
  if (audioUnlocked.value) {
    if (isListeningMode.value) {
      enterListeningModeItem();
    }
    void playSentence({ count: autoPlayCount.value });
  }
});

watch(showAnswer, (visible) => {
  if (!visible) return;
  // 保存动作由答对提交分支显式触发，避免自动揭示答案或重复渲染累计时长。
});

watch(summaryVisible, (visible, wasVisible) => {
  if (!visible || wasVisible) return;
  triggerSummaryCelebration();
});

watch(audioUnlocked, (ready) => {
  if (!ready) return;
  const focusIndex = Math.max(activeWordIndex.value, 0);
  nextTick(() => rowRef.value?.focusWord(focusIndex));
});

syncPracticeLaunchFromStorage();

onMounted(async () => {
  if (!chapterPublicId.value) return;
  rootThemeSnapshot.theme = document.documentElement.getAttribute('data-theme') || '';
  rootThemeSnapshot.mode = document.documentElement.getAttribute('data-theme-mode') || '';
  applyPracticeScopedRootTheme();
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
  finishFx.preload = 'auto';
  errorFx.volume = 0.9;
  rightFx.volume = 0.9;
  finishFx.volume = 0.95;
  errorFx.load();
  rightFx.load();
  finishFx.load();
  reducedMotionMediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  prefersReducedMotion.value = reducedMotionMediaQuery.matches;
  handleReducedMotionChange = (event: MediaQueryListEvent) => {
    prefersReducedMotion.value = event.matches;
  };
  reducedMotionMediaQuery.addEventListener('change', handleReducedMotionChange);
  if (Object.keys(route.query).length) {
    void router.replace({ name: 'practice', params: { chapterPublicId: chapterPublicId.value } });
  }
  nextTick(() => rowRef.value?.focusWord(activeWordIndex.value));
  setTimeout(() => rowRef.value?.focusWord(activeWordIndex.value), 0);
  setTimeout(() => rowRef.value?.focusWord(activeWordIndex.value), 120);
  window.addEventListener('keydown', onGlobalKeydown);
  window.addEventListener('pointerdown', onGlobalPointerdown);
  window.addEventListener('blur', handlePageInactive);
  window.addEventListener('focus', handlePageActive);
  document.addEventListener('visibilitychange', handlePageInactive);
  timer = window.setInterval(() => {
    if (!audioUnlocked.value) return;
    if (exitPromptVisible.value) return;
    if (pausePromptVisible.value) return;
    if (resetPromptVisible.value) return;
    if (pageInactivePaused.value) return;
    if (summaryVisible.value) return;
    elapsedSeconds.value += 1;
  }, 1000);
});

watch(
  () => [chapterPublicId.value, practiceMode.value, startMode.value, segmentedPracticeEnabled.value] as const,
  async ([nextChapterPublicId, nextMode, nextStart, nextSegmented], previousTuple) => {
    const [prevChapterPublicId, prevMode, prevStart, prevSegmented] = previousTuple ?? ['', undefined, undefined, undefined];
    if (!nextChapterPublicId) return;
    if (nextChapterPublicId !== prevChapterPublicId) {
      syncPracticeLaunchFromStorage();
    }
    if (
      nextChapterPublicId === prevChapterPublicId &&
      nextMode === prevMode &&
      nextStart === prevStart &&
      nextSegmented === prevSegmented
    ) {
      return;
    }
    chapterCompletionReported.value = false;
    await loadPracticeChapterData(nextChapterPublicId);
  },
  { immediate: true },
);

watch(
  () => [chapterPublicId.value, practiceMode.value] as const,
  () => rememberLastPracticeMode(),
  { immediate: true },
);

watch(practicePageTheme, () => {
  applyPracticeScopedRootTheme();
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown);
  window.removeEventListener('pointerdown', onGlobalPointerdown);
  window.removeEventListener('blur', handlePageInactive);
  window.removeEventListener('focus', handlePageActive);
  document.removeEventListener('visibilitychange', handlePageInactive);
  if (timer) window.clearInterval(timer);
  if (puzzleRevealTimer) window.clearTimeout(puzzleRevealTimer);
  if (reducedMotionMediaQuery && handleReducedMotionChange) {
    reducedMotionMediaQuery.removeEventListener('change', handleReducedMotionChange);
  }
  if (audioPlayer) {
    audioPlayer.pause();
    audioPlayer = null;
  }
  finishFx.pause();
  revokeCurrentTtsObjectUrl();
  typingFxPool.length = 0;
  restoreRootThemeFromSnapshot();
});
</script>

<template>
  <main class="practice-screen" :class="practiceThemeClass">
    <header class="flex h-[48px] items-center justify-between border-b border-base-300/80 px-3 md:h-[52px] md:px-5">
      <div class="flex min-w-0 items-center gap-3">
        <button class="btn btn-ghost btn-sm -ml-1 rounded-md shadow-none hover:bg-base-200/70 md:-ml-1.5" type="button" @click="openExitPrompt">
          <Icon icon="solar:alt-arrow-left-linear" class="text-lg" />
        </button>
        <div class="flex min-w-0 flex-wrap items-center gap-2.5">
          <strong class="truncate text-base font-black md:text-lg">{{ currentChapter?.title || 'Chapter' }}</strong>
          <span class="shrink-0 text-sm text-base-content/55">({{ currentSourceSentenceIndex + 1 }} / {{ sentences.length || 0 }})</span>
        </div>
      </div>
      <div class="flex shrink-0 items-center gap-1.5 md:gap-2">
        <div
          class="inline-flex h-8 items-center gap-1.5 rounded-md border border-base-300/70 bg-base-100/86 px-2.5 text-sm font-semibold"
          :class="pageInactivePaused ? 'text-error border-error/35' : 'text-base-content/72'"
          title="练习时长"
        >
          <Icon icon="solar:clock-circle-linear" class="text-base" />
          <span>{{ formatTime(elapsedSeconds) }}</span>
        </div>
        <div class="dropdown dropdown-bottom dropdown-end">
          <button
            type="button"
            tabindex="0"
            class="btn btn-ghost btn-sm h-8 min-h-0 gap-1.5 rounded-md px-2 text-sm font-semibold shadow-none hover:bg-base-200/70"
          >
            <Icon :icon="currentPracticeModeMenuItem.icon" class="text-lg" />
            <span class="hidden sm:inline">{{ currentPracticeModeMenuItem.label }}</span>
            <Icon icon="solar:alt-arrow-down-linear" class="text-sm text-base-content/55" />
          </button>
          <ul
            tabindex="0"
            class="dropdown-content menu z-[120] mt-2 w-48 overflow-hidden rounded-xl border border-base-300 bg-base-100 p-2 shadow-xl"
          >
            <li v-for="item in practiceModeMenuItems" :key="item.key">
              <button
                type="button"
                class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left"
                :class="[
                  item.disabled ? 'pointer-events-none opacity-45' : '',
                  item.mode === practiceMode ? 'bg-primary/12 text-primary' : 'text-base-content hover:bg-base-200/70',
                ]"
                :disabled="item.disabled"
                @click="item.mode && requestPracticeModeSwitch(item.mode)"
              >
                <Icon :icon="item.icon" class="text-lg" />
                <span class="min-w-0 flex-1">
                  <span class="block text-sm font-bold">{{ item.label }}</span>
                  <span class="block truncate text-xs opacity-65">{{ item.description }}</span>
                </span>
              </button>
            </li>
          </ul>
        </div>
        <div class="tooltip tooltip-bottom" data-tip="练习内容">
          <button type="button" class="btn btn-ghost btn-sm btn-circle shadow-none hover:bg-base-200/70" @click="openLearningContent">
            <Icon icon="solar:list-check-linear" class="text-lg" />
          </button>
        </div>
        <div class="practice-settings-anchor">
          <div class="tooltip tooltip-bottom" data-tip="设置">
            <button
              ref="settingsButtonRef"
              type="button"
              data-practice-settings-toggle="true"
              class="btn btn-ghost btn-sm btn-circle shadow-none hover:bg-base-200/70"
              :class="settingsVisible ? 'bg-base-200/80 text-primary' : ''"
              @click="toggleSettingsMenu"
            >
              <Icon icon="solar:settings-linear" class="text-lg" />
            </button>
          </div>
          <Transition name="practice-settings">
            <section
              v-if="settingsVisible"
              ref="settingsMenuRef"
              class="practice-settings-menu"
              role="menu"
              aria-label="练习设置"
            >
              <div class="practice-settings-head">
                <strong>练习设置</strong>
                <span>只影响当前浏览器的练习体验</span>
              </div>

              <div class="practice-settings-grid">
                <div class="practice-settings-block">
                  <p class="practice-settings-label">答案显示风格</p>
                  <div class="practice-settings-segment">
                    <button
                      v-for="item in answerDisplayStyleOptions"
                      :key="item.value"
                      type="button"
                      :class="['practice-settings-choice', answerDisplayStyle === item.value ? 'is-active' : '']"
                      @click="setAnswerDisplayStyle(item.value)"
                    >
                      <span>{{ item.label }}</span>
                      <small>{{ item.description }}</small>
                    </button>
                  </div>

                  <div class="practice-settings-subblock">
                    <p class="practice-settings-label">练习页面主题</p>
                    <div class="practice-settings-theme-grid">
                      <button
                        v-for="item in practiceThemeOptions"
                        :key="item.value"
                        type="button"
                        :class="['practice-settings-choice practice-settings-theme-choice', practicePageTheme === item.value ? 'is-active' : '']"
                        @click="setPracticePageTheme(item.value)"
                      >
                        <span>{{ item.label }}</span>
                        <small>{{ item.description }}</small>
                      </button>
                    </div>
                  </div>
                </div>

                <div class="practice-settings-block">
                  <p class="practice-settings-label">发音偏好</p>
                  <select class="practice-settings-select" :value="pronunciation.ttsVoice" @change="setTtsVoiceFromEvent">
                    <option v-for="item in pronunciationOptions" :key="item.value" :value="item.value">
                      {{ item.label }} · {{ item.accent }}
                    </option>
                  </select>
                  <div class="practice-settings-sliders">
                    <label>
                      <span>语速 {{ pronunciation.ttsRate.toFixed(1) }}x</span>
                      <input
                        type="range"
                        min="0.7"
                        max="1.3"
                        step="0.1"
                        :value="pronunciation.ttsRate"
                        @input="setTtsRate"
                      />
                    </label>
                    <label>
                      <span>音量 {{ pronunciation.ttsVolume }}%</span>
                      <input
                        type="range"
                        min="40"
                        max="100"
                        step="5"
                        :value="pronunciation.ttsVolume"
                        @input="setTtsVolume"
                      />
                    </label>
                  </div>
                  <button type="button" class="practice-settings-ghost-btn" @click="previewSettingsVoice">
                    <Icon icon="solar:volume-loud-linear" />
                    试听当前句
                  </button>
                </div>

                <div class="practice-settings-block">
                  <p class="practice-settings-label">自动播放次数</p>
                  <div class="practice-settings-counts">
                    <button
                      v-for="count in playCountOptions"
                      :key="`auto-${count}`"
                      type="button"
                      :class="['practice-settings-count', autoPlayCount === count ? 'is-active' : '']"
                      @click="setAutoPlayCount(count)"
                    >
                      {{ count }}次
                    </button>
                  </div>
                  <p class="practice-settings-note">每题出现时自动朗读。</p>
                </div>

                <div class="practice-settings-block">
                  <p class="practice-settings-label">答对播放次数</p>
                  <div class="practice-settings-counts">
                    <button
                      v-for="count in playCountOptions"
                      :key="`correct-${count}`"
                      type="button"
                      :class="['practice-settings-count', correctReplayCount === count ? 'is-active' : '']"
                      @click="setCorrectReplayCount(count)"
                    >
                      {{ count }}次
                    </button>
                  </div>
                  <p class="practice-settings-note">答对后再次朗读巩固。</p>
                </div>

                <div class="practice-settings-block">
                  <p class="practice-settings-label">练习配额</p>
                  <p class="practice-settings-note">尊贵会员每日 {{ freeDailyQuotaMinutes }} 分钟，VIP 不限时。</p>
                </div>

                <div class="practice-settings-block practice-settings-row">
                  <div>
                    <p class="practice-settings-label">分段练习</p>
                    <p class="practice-settings-note">
                      {{ canUseSegmentedPractice ? '按练习单元逐步完成。' : '当前章节暂无拆分数据。' }}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    class="toggle toggle-primary toggle-sm"
                    :checked="segmentedPracticeEnabled"
                    :disabled="!canUseSegmentedPractice"
                    @change="handlePracticeSettingsSegmentedChange"
                  />
                </div>

                <div class="practice-settings-block">
                  <p class="practice-settings-label">字体</p>
                  <div class="practice-settings-counts">
                    <button
                      type="button"
                      :class="['practice-settings-count', fontFamily === 'system' ? 'is-active' : '']"
                      @click="setFontFamily('system')"
                    >
                      系统
                    </button>
                    <button
                      type="button"
                      :class="['practice-settings-count', fontFamily === 'anonymouspro' ? 'is-active' : '']"
                      @click="setFontFamily('anonymouspro')"
                    >
                      等宽
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </Transition>
        </div>
        <div class="tooltip tooltip-bottom" data-tip="暂停练习">
          <button type="button" class="btn btn-ghost btn-sm btn-circle shadow-none hover:bg-base-200/70" @click="openPausePrompt">
            <Icon icon="solar:pause-circle-linear" class="text-lg" />
          </button>
        </div>
        <div class="tooltip tooltip-bottom" data-tip="重置进度">
          <button type="button" class="btn btn-ghost btn-sm btn-circle text-error shadow-none hover:bg-error/10" @click="openResetPrompt">
            <Icon icon="solar:restart-linear" class="text-lg" />
          </button>
        </div>
      </div>
    </header>

    <div v-if="modeSwitchPromptVisible" class="modal modal-open">
      <div class="modal-box w-11/12 max-w-lg rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
        <div class="flex items-center justify-between border-b border-base-300 px-5 py-4 md:px-6">
          <h3 class="text-xl font-black tracking-tight md:text-2xl">切换练习模式</h3>
          <button type="button" class="btn btn-ghost btn-circle btn-sm" @click="closeModeSwitchPrompt">
            <Icon icon="solar:close-line-duotone" class="text-xl" />
          </button>
        </div>
        <div class="space-y-4 px-5 py-5 md:px-6 md:py-6">
          <p class="text-sm leading-7 text-base-content/68 md:text-base">
            切换后会结束当前「{{ currentPracticeModeMenuItem.label }}」模式，并从第一句开始「{{ pendingSwitchModeLabel }}」模式。
          </p>
          <div class="rounded-xl bg-primary/8 px-4 py-3 text-sm font-semibold leading-6 text-primary">
            当前进度会先自动保存；新模式会从第 1 句重新开始。
          </div>
          <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" class="btn btn-ghost rounded-[0.95rem]" @click="closeModeSwitchPrompt">继续当前模式</button>
            <button type="button" class="btn btn-primary rounded-[0.95rem]" @click="confirmPracticeModeSwitch">
              开始{{ pendingSwitchModeLabel }}模式
            </button>
          </div>
        </div>
      </div>
      <div class="modal-backdrop bg-black/50"></div>
    </div>

    <div v-if="exitPromptVisible" class="modal modal-open">
      <div class="modal-box w-11/12 max-w-xl rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
        <div class="flex items-center justify-between border-b border-base-300 px-5 py-4 md:px-6">
          <h3 class="text-xl font-black tracking-tight md:text-2xl">退出游戏</h3>
          <button type="button" class="btn btn-ghost btn-circle btn-sm" @click="closeExitPrompt">
            <Icon icon="solar:close-line-duotone" class="text-xl" />
          </button>
        </div>

        <div class="space-y-4 px-5 py-5 md:px-6 md:py-6">
          <div role="alert" class="alert rounded-md border border-primary/15 bg-primary/6 px-4 py-3 text-primary shadow-none">
            <span class="justify-center text-center text-sm font-semibold leading-6 md:text-base">
              每一次的进步都值得骄傲，休息后再继续前进吧！
            </span>
          </div>

          <div class="grid gap-3">
            <button
              type="button"
              class="btn btn-ghost h-14 justify-between rounded-lg border border-base-300/70 bg-base-100 px-4 text-left text-base font-bold shadow-none hover:border-primary/40 hover:bg-primary/5 md:h-16 md:px-5 md:text-lg"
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
              class="btn btn-ghost h-14 justify-between rounded-lg border border-base-300/70 bg-base-100 px-4 text-left text-base font-bold shadow-none hover:border-primary/40 hover:bg-primary/5 md:h-16 md:px-5 md:text-lg"
              @click="leaveToChapterList"
            >
              <span class="inline-flex items-center gap-3">
                <Icon icon="solar:list-check-minimalistic-linear" class="text-xl text-base-content/55 md:text-2xl" />
                <span>返回章节列表</span>
              </span>
              <Icon icon="solar:alt-arrow-right-linear" class="text-xl text-base-content/35 md:text-2xl" />
            </button>
          </div>

          <button type="button" class="btn btn-primary btn-md btn-block rounded-lg md:btn-lg" @click="closeExitPrompt">
            <Icon icon="solar:play-line-duotone" class="text-xl md:text-2xl" />
            <span>继续游戏</span>
          </button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button type="button" @click="closeExitPrompt">关闭</button>
      </form>
    </div>

    <div v-if="pausePromptVisible" class="modal modal-open">
      <div class="modal-box w-11/12 max-w-xl rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
        <div class="flex items-center justify-between border-b border-base-300 px-5 py-4 md:px-6">
          <h3 class="text-xl font-black tracking-tight md:text-2xl">暂停练习</h3>
          <button type="button" class="btn btn-ghost btn-circle btn-sm" @click="closePausePrompt">
            <Icon icon="solar:close-line-duotone" class="text-xl" />
          </button>
        </div>

        <div class="space-y-4 px-5 py-5 md:px-6 md:py-6">
          <div role="alert" class="alert rounded-md border border-primary/15 bg-primary/6 px-4 py-3 text-primary shadow-none">
            <span class="justify-center text-center text-sm font-semibold leading-6 md:text-base">
              当前练习可以先暂停一下，稍后回来我们会接着这次进度继续。
            </span>
          </div>

          <div class="grid gap-3">
            <button
              type="button"
              class="btn btn-ghost h-14 justify-between rounded-lg border border-base-300/70 bg-base-100 px-4 text-left text-base font-bold shadow-none hover:border-primary/40 hover:bg-primary/5 md:h-16 md:px-5 md:text-lg"
              @click="leaveToHome"
            >
              <span class="inline-flex items-center gap-3">
                <Icon icon="solar:home-2-linear" class="text-xl text-base-content/55 md:text-2xl" />
                <span>保存进度并返回首页</span>
              </span>
              <Icon icon="solar:alt-arrow-right-linear" class="text-xl text-base-content/35 md:text-2xl" />
            </button>

            <button
              type="button"
              class="btn btn-ghost h-14 justify-between rounded-lg border border-base-300/70 bg-base-100 px-4 text-left text-base font-bold shadow-none hover:border-primary/40 hover:bg-primary/5 md:h-16 md:px-5 md:text-lg"
              @click="leaveToChapterList"
            >
              <span class="inline-flex items-center gap-3">
                <Icon icon="solar:list-check-minimalistic-linear" class="text-xl text-base-content/55 md:text-2xl" />
                <span>保存进度并返回章节列表</span>
              </span>
              <Icon icon="solar:alt-arrow-right-linear" class="text-xl text-base-content/35 md:text-2xl" />
            </button>
          </div>

          <button type="button" class="btn btn-primary btn-md btn-block rounded-lg md:btn-lg" @click="closePausePrompt">
            <Icon icon="solar:play-line-duotone" class="text-xl md:text-2xl" />
            <span>继续练习</span>
          </button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button type="button" @click="closePausePrompt">关闭</button>
      </form>
    </div>

    <div class="mt-1 px-3 leading-none md:px-5">
      <progress class="progress progress-primary block h-[6px] w-full" :value="progressPercent" max="100"></progress>
    </div>

    <Transition name="answer-preview">
      <div v-if="answerPreviewVisible && currentSentence && (!showAnswer || forcedRevealMistakes)" class="answer-preview-float">
        <PracticeAnswerCard
          variant="preview"
          :items="answerDisplayItems"
          :chinese-text="answerCardChineseText"
          :overall-phonetic="overallPhonetic"
          :phonetic-mode="phoneticMode"
          :sentence-text="answerCardSentenceText"
          :grammar-units="answerCardGrammarUnits"
          :display-style="answerDisplayStyle"
          @replay="replaySentence"
        />
      </div>
    </Transition>

    <section
      v-if="currentSentence"
      ref="practiceStageRef"
      class="practice-stage mt-1 gap-4 px-3 py-6 md:gap-5 md:px-5 md:py-8"
    >
      <p
        v-if="!showAnswer && shouldShowChineseHint && displayChineseHint"
        class="practice-hint max-w-4xl text-center text-lg font-semibold leading-8 text-base-content/70 md:text-[1.75rem]"
      >
        {{ displayChineseHint }}
      </p>
      <PracticePuzzleRow
        v-if="!showAnswer && isPuzzleMode"
        :available-tokens="puzzleAvailableTokens"
        :selected-tokens="puzzleSelectedTokens"
        :selected-token-ids="puzzleSelectedTokenIds"
        :enabled="audioUnlocked"
        :has-error="puzzleError"
        :error-nonce="wrongShakeNonce"
        @choose="choosePuzzleToken"
        @unchoose="unchoosePuzzleToken"
        @clear="clearPuzzleSelection"
      />
      <WordInputRow
        v-if="(!showAnswer || showCorrectionRow) && !isListeningMode && !isPuzzleMode"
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
        ref="answerCardRef"
        variant="inline"
        :items="answerDisplayItems"
        :chinese-text="answerCardChineseText"
        :overall-phonetic="overallPhonetic"
          :phonetic-mode="phoneticMode"
          :sentence-text="answerCardSentenceText"
          :grammar-units="answerCardGrammarUnits"
          :display-style="answerDisplayStyle"
          @replay="replaySentence"
        />
    </section>

    <section v-else class="practice-stage justify-center px-4 py-8 md:px-5 md:py-10">
      <p class="text-lg text-base-content/60">该章节暂无句子。</p>
    </section>

    <div
      v-if="segmentedStatusMeta.visible"
      class="mx-3 mb-1.5 flex items-center justify-center gap-2 md:mx-5"
    >
      <span class="seg-progress-tag">分段练习</span>
      <span class="seg-progress-text">{{ segmentedStatusMeta.current }}/{{ segmentedStatusMeta.total }}</span>
      <button
        v-if="segmentedStatusMeta.canSkip"
        type="button"
        class="seg-skip-btn"
        @click="skipSegmentedPartsForCurrentSentence"
      >
        <span>跳过</span>
        <Icon icon="mdi:arrow-right" class="seg-skip-icon" />
      </button>
    </div>

    <footer class="mt-3 px-3 pb-3 md:mt-4 md:px-5 md:pb-4">
      <div class="mx-auto flex max-w-6xl flex-wrap justify-center gap-2.5 md:gap-3">
        <button
          v-if="practiceItemIndex > 0"
          type="button"
          class="btn btn-ghost h-10 w-10 min-h-0 rounded-lg border border-base-300/70 bg-base-100 p-0 text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
          title="上一句 (Shift + ←)"
          @click="prevSentence"
        >
          <Icon icon="solar:alt-arrow-left-linear" class="text-base text-base-content/66" />
        </button>

        <button
          type="button"
          class="btn btn-ghost h-10 min-h-0 gap-1.5 rounded-lg border border-base-300/70 bg-base-100 px-3 py-0 normal-case text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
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
          data-answer-preview-toggle="true"
          class="btn btn-ghost h-10 min-h-0 gap-1.5 rounded-lg border border-base-300/70 bg-base-100 px-3 py-0 normal-case text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
          @click="toggleAnswerPreview"
        >
          <span class="flex items-center gap-0.5">
            <span class="badge badge-ghost badge-sm font-mono">Ctrl</span>
            <span class="badge badge-ghost badge-sm font-mono">;</span>
          </span>
          <span class="font-medium">{{ answerPreviewVisible ? '隐藏答案' : '显示答案' }}</span>
        </button>

        <button
          v-if="!isListeningMode && !isPuzzleMode"
          type="button"
          class="btn btn-ghost h-10 min-h-0 gap-1.5 rounded-lg border border-base-300/70 bg-base-100 px-3 py-0 normal-case text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
          @click="checkWord(activeWordIndex)"
        >
          <span class="badge badge-ghost badge-sm font-mono">Enter</span>
          <span class="font-medium">提交</span>
        </button>

        <button
          v-if="practiceItemIndex < practiceItems.length - 1"
          type="button"
          class="btn btn-ghost h-10 w-10 min-h-0 rounded-lg border border-base-300/70 bg-base-100 p-0 text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
          title="下一句 (Shift + →)"
          @click="nextSentence"
        >
          <Icon icon="solar:alt-arrow-right-linear" class="text-base text-base-content/66" />
        </button>
      </div>
    </footer>

    <div v-if="currentSentence" class="tooltip tooltip-left practice-feedback-fab-wrap" data-tip="错误反馈">
      <button
        type="button"
        class="practice-feedback-fab"
        aria-label="错误反馈"
        @click="openSentenceFeedback"
      >
        <Icon icon="solar:flag-2-linear" class="text-[1.05rem]" />
      </button>
    </div>

    <div v-if="sentenceFeedbackVisible" class="modal modal-open z-[150]">
      <div class="modal-box practice-feedback-modal">
        <div class="practice-feedback-head">
          <h3>错误反馈</h3>
          <p>提交后会直接发送给教研团队邮箱，帮助我们尽快修正内容。</p>
        </div>
        <form class="practice-feedback-form" @submit.prevent="submitCurrentSentenceFeedback">
          <div class="practice-feedback-context">
            <p><span>课程：</span>{{ currentCourseTitle || '-' }}</p>
            <p><span>章节：</span>{{ currentChapter?.title || '-' }}</p>
            <p><span>练习模式：</span>{{ practiceModeLabel(practiceMode) }}</p>
            <p><span>句子英文：</span>{{ currentSentence?.englishText || '-' }}</p>
            <p><span>句子中文：</span>{{ currentSentence?.chineseText || '暂无中文释义' }}</p>
          </div>

          <label class="practice-feedback-field">
            <span><em class="practice-required-star">*</em>其他问题描述（最多120字）</span>
            <textarea
              v-model.trim="sentenceFeedbackForm.message"
              maxlength="120"
              rows="3"
              placeholder="请简要描述你发现的问题，例如哪一段翻译不准确。"
            ></textarea>
          </label>

          <p v-if="feedbackError" class="practice-feedback-error">{{ feedbackError }}</p>
          <div class="practice-feedback-actions">
            <button type="button" class="btn btn-ghost" :disabled="feedbackSubmitting" @click="closeSentenceFeedback">取消</button>
            <button type="submit" class="btn btn-primary" :disabled="feedbackSubmitting">
              {{ feedbackSubmitting ? '提交中...' : '提交反馈' }}
            </button>
          </div>
        </form>
      </div>
      <button type="button" class="modal-backdrop" @click="closeSentenceFeedback">关闭</button>
    </div>

    <div v-if="feedbackAckVisible" class="modal modal-open z-[155]">
      <div class="modal-box w-11/12 max-w-sm rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl">
        <h3 class="text-lg font-extrabold text-base-content">提示</h3>
        <p class="mt-2 text-sm leading-7 text-base-content/75">{{ feedbackAckText }}</p>
        <div class="mt-5 flex justify-end">
          <button type="button" class="btn btn-primary btn-sm rounded-lg px-5" @click="closeFeedbackAck">知道了</button>
        </div>
      </div>
      <button type="button" class="modal-backdrop" @click="closeFeedbackAck">关闭</button>
    </div>

    <div v-if="readyPromptVisible" class="modal modal-open">
      <div class="modal-box flex max-h-[min(720px,calc(100vh-64px))] w-11/12 max-w-2xl flex-col overflow-hidden rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
        <div class="flex items-center justify-between border-b border-base-300 px-5 py-4 md:px-6">
          <div class="min-w-0">
            <h3 class="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xl font-black tracking-tight md:text-2xl">
              <span>练习内容</span>
              <span v-if="readyPromptHasProgress" class="text-sm font-semibold tracking-normal text-primary">
                {{ readyPromptProgressText }}
              </span>
            </h3>
          </div>
          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-md bg-transparent text-base-content/72 transition hover:bg-primary/8 hover:text-primary"
            @click="closeLearningContent"
          >
            <Icon icon="mdi:close" class="text-[1.35rem]" />
          </button>
        </div>

        <div class="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-5 md:px-6 md:py-6">
          <div
            v-for="(item, index) in visibleReadyPromptItems"
            :key="item.key"
            class="flex items-center rounded-md bg-base-100 px-3 py-2 text-sm leading-6 text-base-content/76"
          >
            <span class="mr-1 inline-flex w-4 items-center justify-center">
              <Icon
                v-if="isReadyPromptItemCurrent(index)"
                icon="mdi:arrow-right"
                class="text-base text-primary"
              />
              <Icon
                v-else-if="isReadyPromptItemCompleted(item)"
                icon="mdi:check"
                class="text-base text-[#14a38b]"
              />
              <Icon
                v-else
                icon="mdi:circle-outline"
                class="text-[0.72rem] text-base-content/22"
              />
            </span>
            <span
              class="mr-2 inline-flex w-6 items-center justify-end text-xs font-semibold text-base-content/62"
            >
              <span>{{ index + 1 }}.</span>
            </span>
            <span>{{ item.answerText }}</span>
          </div>
        </div>

        <div class="flex flex-col-reverse gap-3 border-t border-base-300 px-5 py-4 sm:flex-row sm:justify-end md:px-6">
          <button
            v-if="readyPromptHasProgress"
            type="button"
            class="btn btn-ghost rounded-lg"
            @click="startFromReadyPrompt('restart')"
          >
            重头开始
          </button>
          <button
            type="button"
            class="btn btn-primary rounded-lg"
            @click="startFromReadyPrompt(readyPromptHasProgress && !hasCompletedAllSentences ? 'resume' : startMode)"
          >
            {{ readyPromptPrimaryLabel }}
          </button>
        </div>
      </div>
      <div class="modal-backdrop bg-black/50"></div>
    </div>

    <div v-if="resetPromptVisible" class="modal modal-open">
      <div class="modal-box w-11/12 max-w-lg rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
        <div class="flex items-center justify-between border-b border-base-300 px-5 py-4 md:px-6">
          <h3 class="text-xl font-black tracking-tight md:text-2xl">重置进度</h3>
          <button type="button" class="btn btn-ghost btn-circle btn-sm" @click="closeResetPrompt">
            <Icon icon="solar:close-line-duotone" class="text-xl" />
          </button>
        </div>
        <div class="space-y-4 px-5 py-5 md:px-6 md:py-6">
          <p class="text-sm leading-7 text-base-content/68 md:text-base">
            会清空当前章节在当前练习模式下{{ segmentedPracticeEnabled ? '（拆分练习）' : '' }}的完成记录和续练断点，并从头开始当前练习。
          </p>
          <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" class="btn btn-ghost rounded-[0.95rem]" @click="closeResetPrompt">取消</button>
            <button type="button" class="btn btn-error rounded-[0.95rem] text-white" @click="confirmResetProgress">重置并重新开始</button>
          </div>
        </div>
      </div>
      <div class="modal-backdrop bg-black/50"></div>
    </div>

    <div v-if="summaryVisible" class="summary-mask">
      <section ref="summaryModalRef" class="summary-modal">
        <header class="summary-head">
          <div class="summary-title-wrap">
            <span class="summary-title-icon">
              <Icon icon="solar:diploma-verified-bold-duotone" />
            </span>
            <h4>练习结算</h4>
          </div>
          <div class="summary-links">
            <button type="button" class="summary-top-btn" @click="router.push({ name: 'HomeView' })">
              <Icon icon="solar:home-angle-linear" />
              <span>回到首页</span>
            </button>
            <button type="button" class="summary-top-btn" @click="goCourseListFromSummary()">
              <Icon icon="solar:list-bold" />
              <span>课程列表</span>
            </button>
          </div>
        </header>

        <section class="summary-hero">
          <div class="summary-grade">
            <div class="summary-grade-ring">
              <span>{{ gradeLetter }}</span>
            </div>
            <strong>{{ score }}</strong>
            <em>分</em>
          </div>
          <div class="summary-score-meta">
            <span class="summary-score-chip summary-score-chip--success">
              <Icon icon="solar:check-circle-bold" />
              <em>完成</em>
              <strong>{{ completedSentenceTotal }} / {{ sentences.length }}</strong>
            </span>
            <span class="summary-score-chip summary-score-chip--warning">
              <Icon icon="solar:restart-circle-bold" />
              <em>一次命中</em>
              <strong>{{ firstHitSentenceIndexes.size }}</strong>
            </span>
            <span class="summary-score-chip summary-score-chip--danger">
              <Icon icon="solar:close-circle-bold" />
              <em>跳过</em>
              <strong>{{ skippedCount }}</strong>
            </span>
          </div>
        </section>

        <section class="summary-inline-metrics">
          <div class="summary-inline-metric">
            <span class="summary-inline-icon summary-inline-icon--time">
              <Icon icon="solar:clock-circle-bold-duotone" />
            </span>
            <div>
              <p class="summary-inline-metric__label">练习时长</p>
              <strong class="summary-inline-metric__value">{{ formatMinutesSeconds(elapsedSeconds) }}</strong>
            </div>
          </div>
          <div class="summary-inline-metric">
            <span class="summary-inline-icon summary-inline-icon--check">
              <Icon icon="solar:clipboard-check-bold-duotone" />
            </span>
            <div>
              <p class="summary-inline-metric__label">答题次数</p>
              <strong class="summary-inline-metric__value">{{ totalChecks }}</strong>
            </div>
          </div>
          <div class="summary-inline-metric">
            <span class="summary-inline-icon summary-inline-icon--streak">
              <Icon icon="solar:target-bold-duotone" />
            </span>
            <div>
              <p class="summary-inline-metric__label">最大连击</p>
              <strong class="summary-inline-metric__value">{{ maxStreak }}</strong>
            </div>
          </div>
          <div class="summary-inline-metric">
            <span class="summary-inline-icon summary-inline-icon--avg">
              <Icon icon="solar:stopwatch-bold-duotone" />
            </span>
            <div>
              <p class="summary-inline-metric__label">平均用时</p>
              <strong class="summary-inline-metric__value">{{ formatMinutesSeconds(averageSecondsPerSentence) }}</strong>
            </div>
          </div>
        </section>

        <section class="summary-analysis">
          <h3>
            <span></span>
            数据分析
          </h3>
          <div class="summary-ring-grid">
            <article
              v-for="item in ringMetrics"
              :key="item.label"
              class="summary-ring-item"
              :style="{
                '--ring-track': 'color-mix(in srgb, var(--color-base-content) 20%, transparent)',
              }"
            >
              <div class="summary-ring-svg-wrap">
                <svg class="summary-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
                  <circle class="summary-ring-track" cx="50" cy="50" :r="SUMMARY_RING_RADIUS" />
                  <circle
                    class="summary-ring-value"
                    cx="50"
                    cy="50"
                    :r="SUMMARY_RING_RADIUS"
                    :stroke="item.color"
                    :style="{
                      strokeDasharray: ringStrokeDasharray(summaryRingPercent(item)),
                      strokeDashoffset: '0',
                    }"
                  />
                </svg>
                <strong class="summary-ring-item__value">{{ `${summaryRingPercent(item)}%` }}</strong>
              </div>
              <p>{{ item.label }}</p>
            </article>

            <article class="summary-ring-item summary-ring-item--text">
              <div class="summary-ring-svg-wrap" style="--ring-track: color-mix(in srgb, var(--color-base-content) 20%, transparent)">
                <svg class="summary-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
                  <circle class="summary-ring-track" cx="50" cy="50" :r="SUMMARY_RING_RADIUS" />
                  <circle
                    class="summary-ring-value"
                    cx="50"
                    cy="50"
                    :r="SUMMARY_RING_RADIUS"
                    stroke="#ff8a00"
                    :style="{
                      strokeDasharray: ringStrokeDasharray(100),
                      strokeDashoffset: '0',
                    }"
                  />
                </svg>
                <strong class="summary-ring-item__value">{{ averageSecondsPerSentence }}秒</strong>
              </div>
              <p>平均用时</p>
            </article>
          </div>
        </section>

        <footer class="summary-actions">
          <button type="button" class="summary-action-btn" :disabled="!prevChapterPublicId" @click="goPrevLesson">
            <Icon icon="solar:alt-arrow-left-linear" />
            <span>上一课</span>
          </button>
          <button type="button" class="summary-action-btn" @click="resetPractice">
            <Icon icon="solar:restart-linear" />
            <span>再来一次</span>
          </button>
          <button type="button" class="summary-action-btn summary-action-btn--primary" :disabled="!nextChapterPublicId" @click="goNextLesson">
            <span>下一课</span>
            <Icon icon="solar:alt-arrow-right-linear" />
          </button>
        </footer>
      </section>
    </div>
  </main>
</template>

<style scoped>
.practice-screen {
  --practice-page-bg: var(--color-base-200);
  --practice-page-radial: color-mix(in srgb, var(--color-primary) 10%, transparent);
  --practice-header-bg: color-mix(in srgb, var(--color-base-100) 72%, transparent);
  --practice-border: color-mix(in srgb, var(--color-base-content) 12%, transparent);
  height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background:
    radial-gradient(circle at top left, var(--practice-page-radial), transparent 22%),
    linear-gradient(180deg, var(--practice-page-bg), var(--practice-page-bg));
  color: var(--color-base-content);
}

.practice-screen > header {
  border-color: var(--practice-border);
  background: var(--practice-header-bg);
}

.practice-theme-light {
  --practice-page-bg: var(--color-base-200);
}

.practice-theme-dark {
  --color-base-100: #18202c;
  --color-base-200: #101722;
  --color-base-300: #263244;
  --color-base-content: #edf4ff;
  --color-primary: #4f9cff;
  --color-primary-content: #ffffff;
  --practice-page-bg: #101722;
  --practice-page-radial: rgba(79, 156, 255, 0.18);
  --practice-header-bg: rgba(24, 32, 44, 0.78);
  --practice-border: rgba(210, 224, 244, 0.14);
}

.practice-theme-light-eye {
  --color-base-100: #fbf8ee;
  --color-base-200: #f3efdf;
  --color-base-300: #ded6bd;
  --color-base-content: #343329;
  --color-primary: #2f7d67;
  --color-primary-content: #ffffff;
  --practice-page-bg: #f3efdf;
  --practice-page-radial: rgba(96, 155, 126, 0.2);
  --practice-header-bg: rgba(251, 248, 238, 0.78);
  --practice-border: rgba(81, 76, 55, 0.14);
}

.practice-theme-dark-eye {
  --color-base-100: #1e2a24;
  --color-base-200: #141d19;
  --color-base-300: #314138;
  --color-base-content: #eef1e5;
  --color-primary: #76c8a5;
  --color-primary-content: #0f1915;
  --practice-page-bg: #141d19;
  --practice-page-radial: rgba(118, 200, 165, 0.16);
  --practice-header-bg: rgba(30, 42, 36, 0.78);
  --practice-border: rgba(229, 236, 218, 0.14);
}

.practice-theme-light :deep(.answer-showcase:not(.inline)),
.practice-theme-light-eye :deep(.answer-showcase:not(.inline)) {
  background:
    radial-gradient(circle at 12% 10%, color-mix(in srgb, var(--color-primary) 12%, transparent), transparent 28%),
    linear-gradient(180deg, color-mix(in srgb, var(--color-base-100) 94%, white 6%) 0%, var(--color-base-100) 100%);
  border-color: color-mix(in srgb, var(--color-base-content) 10%, transparent);
}

.practice-theme-dark :deep(.answer-showcase:not(.inline)),
.practice-theme-dark-eye :deep(.answer-showcase:not(.inline)) {
  background:
    radial-gradient(circle at 12% 10%, color-mix(in srgb, var(--color-primary) 16%, transparent), transparent 28%),
    linear-gradient(180deg, color-mix(in srgb, var(--color-base-100) 96%, #000 4%) 0%, var(--color-base-100) 100%);
  border-color: color-mix(in srgb, var(--color-base-content) 16%, transparent);
  box-shadow:
    0 24px 54px rgba(0, 0, 0, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.03);
}

.practice-theme-light :deep(.answer-phonetic),
.practice-theme-light :deep(.answer-pos),
.practice-theme-light :deep(.answer-replay-btn),
.practice-theme-light :deep(.answer-replay-inline-btn),
.practice-theme-light-eye :deep(.answer-phonetic),
.practice-theme-light-eye :deep(.answer-pos),
.practice-theme-light-eye :deep(.answer-replay-btn),
.practice-theme-light-eye :deep(.answer-replay-inline-btn),
.practice-theme-dark :deep(.answer-phonetic),
.practice-theme-dark :deep(.answer-pos),
.practice-theme-dark :deep(.answer-replay-btn),
.practice-theme-dark :deep(.answer-replay-inline-btn),
.practice-theme-dark-eye :deep(.answer-phonetic),
.practice-theme-dark-eye :deep(.answer-pos),
.practice-theme-dark-eye :deep(.answer-replay-btn),
.practice-theme-dark-eye :deep(.answer-replay-inline-btn) {
  background: color-mix(in srgb, var(--color-base-100) 84%, transparent);
  border-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}

.practice-theme-dark :deep(.answer-word-line),
.practice-theme-dark-eye :deep(.answer-word-line) {
  color: color-mix(in srgb, var(--color-base-content) 94%, white 6%);
}

.practice-theme-dark :deep(.answer-chinese),
.practice-theme-dark-eye :deep(.answer-chinese) {
  color: var(--color-primary);
}

.answer-preview-float {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  width: fit-content;
  max-width: min(75vw, calc(100vw - 32px));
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

.practice-settings-anchor {
  position: relative;
}

.practice-settings-menu {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 130;
  width: min(680px, calc(100vw - 24px));
  border: 1px solid color-mix(in srgb, var(--color-base-content) 10%, transparent);
  border-radius: 18px;
  background: color-mix(in srgb, var(--color-base-100) 96%, transparent);
  box-shadow: 0 22px 52px color-mix(in srgb, #10233f 18%, transparent);
  backdrop-filter: blur(18px);
  overflow: hidden;
}

.practice-settings-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 18px 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.practice-settings-head strong {
  font-size: 16px;
  font-weight: 900;
  color: var(--color-base-content);
}

.practice-settings-head span {
  font-size: 12px;
  font-weight: 700;
  color: color-mix(in srgb, var(--color-base-content) 52%, transparent);
}

.practice-settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 14px;
}

.practice-settings-block {
  min-width: 0;
  border-radius: 14px;
  background: color-mix(in srgb, var(--color-base-200) 56%, transparent);
  padding: 12px;
}

.practice-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.practice-settings-label {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 900;
  color: color-mix(in srgb, var(--color-base-content) 82%, transparent);
}

.practice-settings-note {
  margin: 8px 0 0;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.45;
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
}

.practice-settings-subblock {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.practice-settings-segment,
.practice-settings-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.practice-settings-theme-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.practice-settings-theme-choice {
  flex: none;
}

.practice-settings-choice,
.practice-settings-count,
.practice-settings-ghost-btn {
  border: 0;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.practice-settings-choice {
  flex: 1 1 76px;
  border-radius: 12px;
  padding: 9px 10px;
  text-align: left;
  color: color-mix(in srgb, var(--color-base-content) 68%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 82%, transparent);
}

.practice-settings-choice span {
  display: block;
  font-size: 12px;
  font-weight: 900;
}

.practice-settings-choice small {
  display: block;
  margin-top: 3px;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.35;
  opacity: 0.7;
}

.practice-settings-choice.is-active,
.practice-settings-count.is-active {
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 13%, var(--color-base-100));
}

.practice-settings-choice:hover,
.practice-settings-count:hover,
.practice-settings-ghost-btn:hover {
  transform: translateY(-1px);
  background: color-mix(in srgb, var(--color-primary) 9%, var(--color-base-100));
}

.practice-settings-count {
  min-width: 52px;
  border-radius: 999px;
  padding: 7px 10px;
  font-size: 12px;
  font-weight: 900;
  color: color-mix(in srgb, var(--color-base-content) 66%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 82%, transparent);
}

.practice-settings-select {
  width: 100%;
  height: 34px;
  border: 0;
  border-radius: 10px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 800;
  color: var(--color-base-content);
  background: color-mix(in srgb, var(--color-base-100) 88%, transparent);
  outline: none;
}

.practice-settings-select:focus {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 30%, transparent);
}

.practice-settings-sliders {
  display: grid;
  gap: 8px;
  margin-top: 10px;
}

.practice-settings-sliders label {
  display: grid;
  gap: 5px;
  font-size: 11px;
  font-weight: 800;
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
}

.practice-settings-sliders input {
  width: 100%;
  accent-color: var(--color-primary);
}

.practice-settings-ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  border-radius: 999px;
  padding: 7px 10px;
  font-size: 12px;
  font-weight: 900;
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 9%, transparent);
}

.practice-settings-enter-active,
.practice-settings-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.practice-settings-enter-from,
.practice-settings-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.985);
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

.practice-stage__statusbar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-inline: 12px;
}

.segmented-toggle {
  border: 1px solid rgba(148, 163, 184, 0.22);
  backdrop-filter: blur(8px);
  transition:
    border-color 0.18s ease,
    background-color 0.18s ease,
    box-shadow 0.18s ease,
    transform 0.18s ease;
}

.segmented-toggle--idle {
  background: color-mix(in srgb, var(--color-base-100) 72%, transparent);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5);
}

.segmented-toggle--active {
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  border-color: color-mix(in srgb, var(--color-primary) 20%, rgba(148, 163, 184, 0.22));
  box-shadow:
    0 8px 18px rgba(15, 23, 42, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.55);
}

.segmented-toggle:hover {
  border-color: color-mix(in srgb, var(--color-primary) 28%, rgba(148, 163, 184, 0.22));
}

.seg-progress-tag {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 18%, transparent);
  padding: 3px 10px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
  color: color-mix(in srgb, var(--color-primary) 82%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-base-100));
}

.seg-progress-text {
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
}

.seg-skip-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 20%, transparent);
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
  background: transparent;
  cursor: pointer;
  transition: all 0.16s ease;
}

.seg-skip-btn:hover {
  color: var(--color-primary);
  border-color: color-mix(in srgb, var(--color-primary) 42%, transparent);
  background: color-mix(in srgb, var(--color-primary) 6%, transparent);
}

.seg-skip-icon {
  font-size: 12px;
}

.practice-feedback-fab-wrap {
  position: fixed;
  right: 18px;
  bottom: 16px;
  z-index: 35;
}

.practice-feedback-fab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 34%, transparent);
  border-radius: 50%;
  color: color-mix(in srgb, var(--color-primary) 85%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-base-100) 90%, transparent);
  box-shadow:
    0 10px 22px rgba(15, 23, 42, 0.12),
    0 2px 6px rgba(15, 23, 42, 0.08);
  backdrop-filter: blur(6px);
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
}

.practice-feedback-fab:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--color-primary) 56%, transparent);
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-base-100));
  box-shadow:
    0 14px 26px rgba(15, 23, 42, 0.16),
    0 4px 10px rgba(15, 23, 42, 0.1);
}

.practice-feedback-modal {
  width: min(92vw, 580px);
  max-width: 580px;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 12%, transparent);
  background: var(--color-base-100);
  padding: 18px 20px;
  box-shadow:
    0 22px 44px rgba(15, 23, 42, 0.16),
    0 8px 18px rgba(15, 23, 42, 0.08);
}

.practice-feedback-head h3 {
  margin: 0;
  font-size: 22px;
  line-height: 1.2;
  font-weight: 800;
  color: var(--color-base-content);
}

.practice-feedback-head p {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.55;
  color: color-mix(in srgb, var(--color-base-content) 66%, transparent);
}

.practice-feedback-form {
  margin-top: 14px;
  display: grid;
  gap: 12px;
}

.practice-feedback-context {
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 12%, transparent);
  background: color-mix(in srgb, var(--color-base-200) 60%, transparent);
  padding: 10px 12px;
}

.practice-feedback-context p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}

.practice-feedback-context p + p {
  margin-top: 4px;
}

.practice-feedback-context span {
  font-weight: 700;
  color: color-mix(in srgb, var(--color-base-content) 88%, transparent);
}

.practice-feedback-field {
  display: grid;
  gap: 7px;
}

.practice-feedback-field > span {
  font-size: 13px;
  line-height: 1.4;
  font-weight: 700;
  color: color-mix(in srgb, var(--color-base-content) 86%, transparent);
}

.practice-required-star {
  margin-right: 4px;
  color: #ef4444;
  font-style: normal;
}

.practice-feedback-field select,
.practice-feedback-field textarea {
  width: 100%;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 14%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--color-base-200) 50%, transparent);
  padding: 9px 12px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--color-base-content);
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
}

.practice-feedback-field textarea {
  resize: vertical;
  min-height: 84px;
}

.practice-feedback-field select:focus,
.practice-feedback-field textarea:focus {
  border-color: color-mix(in srgb, var(--color-primary) 58%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent);
  background: var(--color-base-100);
}

.practice-feedback-field textarea::placeholder {
  color: color-mix(in srgb, var(--color-base-content) 44%, transparent);
}

.practice-feedback-error,
.practice-feedback-success {
  margin: 0;
  border-radius: 10px;
  padding: 9px 11px;
  font-size: 13px;
  line-height: 1.45;
}

.practice-feedback-error {
  border: 1px solid color-mix(in srgb, #f87171 40%, transparent);
  background: color-mix(in srgb, #f87171 12%, var(--color-base-100));
  color: color-mix(in srgb, #ef4444 80%, var(--color-base-content));
}

.practice-feedback-success {
  border: 1px solid color-mix(in srgb, #34d399 40%, transparent);
  background: color-mix(in srgb, #34d399 12%, var(--color-base-100));
  color: color-mix(in srgb, #059669 82%, var(--color-base-content));
}

.practice-feedback-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.start-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: grid;
  place-items: center;
  padding: 24px;
  background: color-mix(in srgb, var(--color-base-100) 76%, transparent);
  backdrop-filter: blur(7px);
}

.summary-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 14px;
  background: rgba(15, 23, 42, 0.38);
  backdrop-filter: blur(7px);
}

.summary-modal {
  width: min(92vw, 1040px);
  max-height: calc(100vh - 28px);
  overflow: auto;
  border-radius: 18px;
  padding: 18px 24px 20px;
  color: #122238;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.92), rgba(246, 250, 255, 0.9));
  border: 1px solid rgba(156, 190, 235, 0.52);
  box-shadow: 0 24px 70px rgba(28, 82, 143, 0.2);
}

.summary-modal::-webkit-scrollbar {
  width: 8px;
}

.summary-modal::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(62, 103, 152, 0.18);
}

.summary-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.summary-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 14px;
}

.summary-title-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  color: #0075de;
  background: linear-gradient(180deg, #eef6ff, #ffffff);
  box-shadow: 0 10px 24px rgba(0, 117, 222, 0.14);
}

.summary-title-icon svg {
  width: 21px;
  height: 21px;
}

.summary-title-wrap h4 {
  margin: 0;
  font-size: clamp(24px, 2.2vw, 34px);
  line-height: 1;
  font-weight: 900;
  letter-spacing: -0.04em;
  color: #102033;
}

.summary-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 14px;
}

.summary-top-btn {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  min-height: 38px;
  padding: 0 18px;
  border: 1px solid rgba(181, 197, 219, 0.52);
  border-radius: 999px;
  color: #152235;
  background: rgba(255, 255, 255, 0.82);
  box-shadow: 0 8px 18px rgba(44, 76, 116, 0.08);
  font-size: 14px;
  font-weight: 800;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.summary-top-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 12px 24px rgba(44, 76, 116, 0.12);
}

.summary-top-btn svg {
  width: 16px;
  height: 16px;
}

.summary-hero,
.summary-inline-metrics,
.summary-analysis {
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.86);
  border: 1px solid rgba(188, 211, 242, 0.58);
  box-shadow: 0 16px 36px rgba(45, 86, 132, 0.08);
}

.summary-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  min-height: 116px;
  padding: 16px 22px;
  margin-bottom: 12px;
}

.summary-grade {
  display: flex;
  align-items: center;
  gap: 20px;
}

.summary-grade-ring {
  position: relative;
  display: grid;
  place-items: center;
  width: 88px;
  height: 88px;
  border-radius: 50%;
  color: #1477f2;
  background:
    radial-gradient(circle, rgba(255, 255, 255, 0.98) 56%, transparent 58%),
    conic-gradient(#2b7cff 0 76deg, #dceaff 76deg 360deg);
  box-shadow: inset 0 0 0 8px rgba(218, 232, 255, 0.72);
}

.summary-grade-ring::after {
  content: '';
  position: absolute;
  inset: 7px;
  border-radius: inherit;
  border: 1px solid rgba(43, 124, 255, 0.1);
}

.summary-grade-ring span {
  position: relative;
  z-index: 1;
  font-size: 38px;
  line-height: 1;
  font-weight: 900;
  letter-spacing: -0.06em;
}

.summary-grade > strong {
  font-size: clamp(36px, 3.8vw, 54px);
  line-height: 1;
  font-weight: 900;
  color: #1677ff;
  font-variant-numeric: tabular-nums;
}

.summary-grade > em {
  align-self: center;
  margin-left: -10px;
  font-size: clamp(18px, 1.8vw, 28px);
  font-style: normal;
  font-weight: 900;
  color: #132338;
}

.summary-score-meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 12px;
}

.summary-score-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border-radius: 999px;
  padding: 8px 14px;
  font-size: 13px;
  line-height: 1.2;
  color: #17304a;
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum' 1;
}

.summary-score-chip svg {
  width: 19px;
  height: 19px;
}

.summary-score-chip--success {
  color: #087a4b;
  background: #eafaf2;
  border: 1px solid #bcebd4;
}

.summary-score-chip--warning {
  color: #a65700;
  background: #fff5e8;
  border: 1px solid #f7d9ad;
}

.summary-score-chip--danger {
  color: #d52222;
  background: #fff0f0;
  border: 1px solid #ffc7c7;
}

.summary-score-chip em {
  font-style: normal;
  font-weight: 800;
}

.summary-score-chip strong {
  font-weight: 900;
  font-size: 14px;
}

.summary-inline-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: stretch;
  gap: 0;
  margin-bottom: 12px;
  padding: 20px 16px;
}

.summary-inline-metric {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 12px;
  text-align: left;
  border-left: 1px solid rgba(183, 199, 220, 0.5);
  padding: 0 20px;
  min-width: 0;
  min-height: 54px;
}

.summary-inline-metric:first-child {
  border-left: none;
}

.summary-inline-icon {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  border-radius: 12px;
}

.summary-inline-icon svg {
  width: 23px;
  height: 23px;
}

.summary-inline-icon--time {
  color: #1677ff;
  background: #eaf4ff;
}

.summary-inline-icon--check {
  color: #10b981;
  background: #eafaf2;
}

.summary-inline-icon--streak {
  color: #7c3aed;
  background: #f1ebff;
}

.summary-inline-icon--avg {
  color: #f59e0b;
  background: #fff5df;
}

.summary-inline-metric__label {
  font-size: 12px;
  font-weight: 700;
  color: #64748b;
  line-height: 1.2;
}

.summary-inline-metric__value {
  margin-top: 4px;
  display: block;
  font-size: 21px;
  font-weight: 900;
  line-height: 1.15;
  min-height: 1.25em;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum' 1;
  letter-spacing: -0.04em;
  color: #122238;
}

.summary-analysis {
  padding: 18px 20px 20px;
}

.summary-analysis h3 {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: 17px;
  line-height: 1.2;
  font-weight: 900;
  letter-spacing: -0.03em;
  color: #132338;
}

.summary-analysis h3 span {
  width: 4px;
  height: 19px;
  border-radius: 999px;
  background: #1677ff;
}

.summary-ring-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  justify-content: center;
  gap: 14px;
  margin-top: 14px;
}

.summary-ring-item {
  display: grid;
  justify-items: center;
  gap: 8px;
  min-width: 0;
}

.summary-ring-item__value {
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum' 1;
}

.summary-ring-svg-wrap {
  position: relative;
  display: grid;
  place-items: center;
  width: 5.7rem;
  height: 5.7rem;
}

.summary-ring-svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.summary-ring-track,
.summary-ring-value {
  fill: none;
  stroke-width: 8.5;
}

.summary-ring-track {
  stroke: var(--ring-track, rgba(210, 223, 241, 0.92));
}

.summary-ring-value {
  stroke-linecap: round;
  transition: stroke-dashoffset 0.28s ease;
}

.summary-ring-svg-wrap > .summary-ring-item__value {
  position: absolute;
  z-index: 1;
  font-size: 15px;
  line-height: 1;
  font-weight: 900;
  color: #122238;
}

.summary-ring-item p {
  margin: 0;
  font-size: 12px;
  font-weight: 800;
  color: #687a90;
  text-align: center;
}

.summary-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 18px;
}

.summary-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-width: 112px;
  min-height: 40px;
  padding: 0 20px;
  border: 1px solid rgba(181, 197, 219, 0.62);
  border-radius: 999px;
  color: #152235;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 10px 22px rgba(44, 76, 116, 0.09);
  font-size: 14px;
  font-weight: 900;
  transition: transform 0.16s ease, box-shadow 0.16s ease, opacity 0.16s ease;
}

.summary-action-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 14px 26px rgba(44, 76, 116, 0.13);
}

.summary-action-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.summary-action-btn svg {
  width: 18px;
  height: 18px;
}

.summary-action-btn--primary {
  color: #fff;
  border-color: #1677ff;
  background: linear-gradient(180deg, #2f83ff, #126ff0);
  box-shadow: 0 14px 28px rgba(22, 119, 255, 0.24);
}

@media (max-width: 1024px) {
  .summary-modal {
    padding: 18px;
  }

  .summary-head,
  .summary-hero {
    align-items: flex-start;
    flex-direction: column;
  }

  .summary-score-meta {
    justify-content: flex-start;
  }

  .summary-inline-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px 0;
  }

  .summary-inline-metric {
    border-left: none;
    justify-content: flex-start;
  }

  .summary-ring-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .summary-actions {
    justify-content: stretch;
  }

  .summary-action-btn {
    flex: 1 1 auto;
  }
}

:global(:root[data-theme="dark"]) .start-overlay {
  background: color-mix(in srgb, var(--color-base-200) 84%, transparent);
}

@media (max-width: 768px) {
  .practice-feedback-fab-wrap {
    right: 12px;
    bottom: 12px;
  }

  .practice-feedback-fab {
    width: 38px;
    height: 38px;
  }

  .practice-stage__statusbar {
    top: 2px;
    left: 0;
    right: 0;
    padding-inline: 12px;
  }

  .practice-stage {
    min-height: 0;
  }

  .answer-preview-float {
    width: min(680px, calc(100vw - 20px));
  }
}

@media (min-width: 768px) {
  .practice-stage__statusbar {
    padding-inline: 20px;
  }
}
</style>
