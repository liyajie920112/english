<script setup lang="ts">
import { Icon } from '@iconify/vue';
import confetti from 'canvas-confetti';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  addLearnedCourse,
  getChapterSentences,
  getPracticeQuotaStatus,
  getMyChapterProgress,
  getCourse,
  getCourses,
  recordReviewWord,
  reportChapterCompletion,
  resetChapterProgress,
  submitSentenceFeedback,
  touchChapterProgress,
} from '../../api/content';
import type {
  Chapter,
  ChapterProgress,
  LearningUnit,
  PracticeMode,
  SentenceFeedbackPayload,
  Sentence,
  SentenceWordMeta,
} from '../../api/types';
import PracticePuzzleRow from './components/PracticePuzzleRow.vue';
import PracticeTopBar from './components/PracticeTopBar.vue';
import PracticeSegmentStatus from './components/PracticeSegmentStatus.vue';
import PracticeWorkspace from './components/PracticeWorkspace.vue';
import { useAuth } from '../../composables/useAuth';
import { useFontPreference } from '../../composables/useFontPreference';
import { usePracticeLaunchState, rememberLastPracticeMode as persistLastPracticeMode } from '../../composables/usePracticeLaunch';
import { usePracticeResumeProgress } from '../../composables/usePracticeResumeProgress';
import { usePracticeSessionFlow } from '../../composables/usePracticeSessionFlow';
import { usePracticeSettings, type PracticeAnswerDisplayStyle, type PracticePageTheme } from '../../composables/usePracticeSettings';
import { usePracticeThemeScope } from '../../composables/usePracticeThemeScope';
import { usePracticeAudio } from '../../composables/usePracticeAudio';
import { usePracticeInputFlow } from '../../composables/usePracticeInputFlow';
import { usePracticeUiState } from '../../composables/usePracticeUiState';
import { usePronunciationPreference } from '../../composables/usePronunciationPreference';
import { getTencentTtsVoices, type TencentTtsVoiceOption } from '../../composables/useTtsCache';
import { resolvePosName, resolvePosUnderlineColor, resolveTagName } from '../../config/linguistics';
import { type PracticeLaunchOptions } from '../../utils/practiceLaunch';
import { calculateUnsyncedPracticeSeconds } from './utils/practiceDurationSync';
import './components/practice-screen.css';

const route = useRoute();
const router = useRouter();
const { currentUser, saveProfile } = useAuth();
const { fontFamily, setFontFamily } = useFontPreference();
const { practiceSettings, setPracticeSettings } = usePracticeSettings();
const { pronunciation, setPronunciationPreference } = usePronunciationPreference();
const chapterPublicId = computed(() => String(route.params.chapterPublicId || ''));
const { practiceLaunch, syncFromStorage: syncPracticeLaunchState, updateLaunchForChapter } = usePracticeLaunchState(chapterPublicId);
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
const summaryVisible = ref(false);
const summaryShownAt = ref(0);
const pendingSwitchMode = ref<PracticeMode | null>(null);
const practiceDataReady = ref(false);
const totalChecks = ref(0);
const manualReplayCount = ref(0);
const firstHitSentenceIndexes = ref<Set<number>>(new Set());
const sentenceTryMap = ref<Record<string, number>>({});
const skippedCount = ref(0);
const currentStreak = ref(0);
const maxStreak = ref(0);
const audioUnlocked = ref(false);
const ttsVoiceOptions = ref<TencentTtsVoiceOption[]>([
  { value: '501008', label: '美式男声' },
]);
const lessonChapters = ref<Chapter[]>([]);
const navCoursePublicId = ref('');
const chapterCompletionReported = ref(false);
const puzzleError = ref(false);
const practiceQuotaBlocked = ref(false);
const quotaLimitModalVisible = ref(false);
const quotaLimitMessage = ref('');
const currentCourseTitle = ref('');
const feedbackSubmitting = ref(false);
const feedbackError = ref('');
const feedbackAckText = ref('');
const sentenceFeedbackForm = ref<Pick<SentenceFeedbackPayload, 'message'>>({
  message: '',
});
const chapterProgress = ref<ChapterProgress | null>(null);
const reviewRecordedWordKeys = ref<Set<string>>(new Set());
const reviewPendingWordKeys = ref<Set<string>>(new Set());
const reviewVisibleWordKeys = ref<Set<string>>(new Set());
const wrongWordTryMap = ref<Record<string, number>>({});
let timer: number | undefined;
let puzzleRevealTimer: number | undefined;
let persistPracticeSettingsTimer: number | undefined;
const reviewVisibilityTimers = new Map<string, number>();
const lastPersistedElapsedSeconds = ref(0);
let lastPersistedCheckpointKey = '';
let isPersistingProgress = false;
let pendingProgressPersist = false;
const rowRef = ref<InstanceType<typeof PracticeWorkspace> | null>(null);
const summaryModalRef = ref<HTMLElement | null>(null);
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
const { practiceThemeClass, captureSnapshot: capturePracticeThemeSnapshot, applyScopedRootTheme: applyPracticeScopedRootTheme, restoreRootTheme: restoreRootThemeFromSnapshot } =
  usePracticeThemeScope(practicePageTheme);
const autoPlayCount = computed(() => practiceSettings.value.autoPlayCount);
const correctReplayCount = computed(() => practiceSettings.value.correctReplayCount);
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
const practiceThresholdOptions: Array<{ label: string; value: number | null }> = [
  { label: '不自动', value: null },
  { label: '1次', value: 1 },
  { label: '2次', value: 2 },
  { label: '3次', value: 3 },
  { label: '4次', value: 4 },
  { label: '5次', value: 5 },
];
const practiceSettingsHydratedFromUser = ref(false);

function queuePersistPracticeSettingsToUser(options: {
  immediate?: boolean;
  overrides?: {
    ignoreCase?: boolean;
    ignorePersonNames?: boolean;
    autoShowAnswerAfter?: number | null;
    autoAddReviewAfter?: number | null;
  };
} = {}) {
  if (!currentUser.value) return;
  const task = async () => {
    try {
      await saveProfile({
        settings: {
          appearance: {
            fontFamily: fontFamily.value,
          },
          pronunciation: {
            ttsVoice: pronunciation.value.ttsVoice,
            ttsRate: pronunciation.value.ttsRate,
            ttsVolume: pronunciation.value.ttsVolume,
          },
          practice: {
            answerDisplayStyle: practiceSettings.value.answerDisplayStyle,
            theme: practiceSettings.value.theme,
            autoPlayCount: practiceSettings.value.autoPlayCount,
            correctReplayCount: practiceSettings.value.correctReplayCount,
            segmented: practiceSettings.value.segmented,
            ignoreCase: options.overrides?.ignoreCase ?? ignoreCaseEnabled.value,
            ignorePersonNames: options.overrides?.ignorePersonNames ?? ignorePersonNamesEnabled.value,
            autoShowAnswerAfter: options.overrides?.autoShowAnswerAfter ?? autoShowAnswerAfter.value,
            autoAddReviewAfter: options.overrides?.autoAddReviewAfter ?? autoAddReviewAfter.value,
          },
        },
      });
    } catch {
      // 本地设置已生效，后端写入失败时静默，避免打断练习流程。
    }
  };

  if (options.immediate) {
    window.clearTimeout(persistPracticeSettingsTimer);
    void task();
    return;
  }
  window.clearTimeout(persistPracticeSettingsTimer);
  persistPracticeSettingsTimer = window.setTimeout(() => {
    void task();
  }, 260);
}
function syncPracticeLaunchFromStorage() {
  syncPracticeLaunchState(route.query as Record<string, unknown>);
}

function updatePracticeLaunchForChapter(chapter: string, overrides: PracticeLaunchOptions) {
  updateLaunchForChapter(chapter, overrides, {
    coursePublicId: navCoursePublicId.value || practiceLaunch.value.coursePublicId,
    source: practiceLaunch.value.source ?? (source.value === 'mine' ? 'mine' : 'plaza'),
    mode: practiceMode.value,
    segmented: segmentedPracticeEnabled.value,
  });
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

function isWordPracticeUnit(value: string) {
  return /^[A-Za-z]+(?:['’][A-Za-z]+)?$/.test(value.trim());
}

function inferLearningUnitKind(unit: LearningUnit, sentence: Sentence): 'word' | 'phrase' | 'sentence' {
  const unitText = canonicalizePracticeText(unit.text || '');
  const sentenceText = canonicalizePracticeText(sentence.englishText || '');
  if (unitText && sentenceText && unitText === sentenceText) return 'sentence';
  return isWordPracticeUnit(unit.text || '') ? 'word' : 'phrase';
}

const practiceItems = computed<PracticeItem[]>(() => {
  const items: PracticeItem[] = [];
  const segmentedEnabled =
    segmentedPracticeEnabled.value && (practiceMode.value === 'translate' || practiceMode.value === 'dictation');

  for (const sentence of sentences.value) {
    const normalizedUnits = (sentence.learningUnits || [])
      .filter((unit): unit is LearningUnit => !!unit && !!unit.text)
      .sort((a, b) => a.order - b.order);
    const fallbackUnit: LearningUnit = {
      id: `sentence-${sentence.publicId}-0`,
      text: sentence.englishText,
      order: 0,
      chineseText: sentence.chineseText || '',
    };
    const hasSentenceUnit = normalizedUnits.some((unit) => inferLearningUnitKind(unit, sentence) === 'sentence');
    const sourceUnits = hasSentenceUnit ? normalizedUnits : [...normalizedUnits, fallbackUnit];
    const unitsToRender = segmentedEnabled
      ? buildSegmentedPracticeUnits(sourceUnits, sentence)
      : buildSentenceOnlyUnits(sourceUnits, sentence);

    for (const unit of unitsToRender) {
      const answerText = (unit.text || '').trim();
      if (!answerText) continue;
      const stage = inferLearningUnitKind(unit, sentence);
      const lowercaseWords = answerText
        .split(/\s+/)
        .map((word) => word.replace(/[.,!?]/g, '').toLowerCase())
        .filter(Boolean);
      const unitWordMeta = (sentence.wordMeta || []).filter((item) =>
        lowercaseWords.includes(item.word.trim().toLowerCase()),
      );
      items.push({
        key: `${sentence.publicId}-${stage}-${unit.order}`,
        sentencePublicId: sentence.publicId,
        chapterPublicId: sentence.chapterPublicId,
        type: toPracticeUnitType(stage),
        stage,
        promptText: answerText,
        answerText,
        chineseText: unit.chineseText?.trim() || sentence.chineseText || '',
        sourceSentence: sentence,
        wordMeta: unitWordMeta.length ? unitWordMeta : sentence.wordMeta || [],
      });
    }
  }

  return items;
});

function toPracticeUnitType(stage: PracticeItem['stage']): PracticeItemType {
  if (stage === 'sentence') return 'sentence';
  if (stage === 'word') return 'phrase_word';
  return 'chunk';
}

function buildSentenceOnlyUnits(sourceUnits: LearningUnit[], sentence: Sentence) {
  const sentenceUnits = sourceUnits.filter((unit) => inferLearningUnitKind(unit, sentence) === 'sentence');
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
  }

  return dedupedUnits;
}

function buildSegmentedPracticeUnits(sourceUnits: LearningUnit[], sentence: Sentence): LearningUnit[] {
  const dedupeMap = new Set<string>();
  const segmentedCandidates: SegmentedUnitCandidate[] = [];
  const sentenceUnits = buildSentenceOnlyUnits(sourceUnits, sentence);
  const sentenceCanonicalSet = new Set(
    sentenceUnits
      .map((unit) => canonicalizePracticeText(unit.text || ''))
      .filter(Boolean),
  );

  for (const unit of sourceUnits) {
    const answerText = (unit.text || '').trim();
    const unitKind = inferLearningUnitKind(unit, sentence);
    if (!answerText || unitKind === 'sentence') continue;

    const normalizedAnswer = answerText.replace(/\s+/g, ' ').trim();
    const stage: 'word' | 'phrase' = unitKind === 'word' ? 'word' : 'phrase';
    const candidate: SegmentedUnitCandidate = {
      key: `${unitKind}-${unit.order}-${normalizedAnswer}`,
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
      text: candidate.text,
      chineseText: candidate.chineseText,
      order: index,
    })),
    ...sentenceUnits,
  ];

  return learningUnits;
}

const currentPracticeItem = computed(() => practiceItems.value[practiceItemIndex.value] || null);
const currentAnswerText = computed(() => currentPracticeItem.value?.answerText || '');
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
const reviewAddedWordIndexes = computed(() =>
  words.value
    .map((word, index) => {
      const normalizedWord = sanitizeReviewWord(word);
      if (!normalizedWord) return -1;
      const key = buildPracticeReviewWordKey(practiceItemIndex.value, normalizedWord);
      return reviewVisibleWordKeys.value.has(key) ? index : -1;
    })
    .filter((index) => index >= 0),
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
const currentChapter = computed(() => lessonChapters.value.find((chapter) => chapter.publicId === chapterPublicId.value) || null);
const currentSourceSentenceIndex = computed(() => {
  const sentencePublicId = currentSentence.value?.publicId;
  if (!sentencePublicId) return 0;
  const index = sentences.value.findIndex((sentence) => sentence.publicId === sentencePublicId);
  return index >= 0 ? index : 0;
});
const {
  currentProgressTrackKey,
  completedSentenceTotal,
  firstUnfinishedSentenceIndex,
  hasCompletedAllSentences,
  resumePracticeItemIndex,
  canResumeFromCheckpoint,
  isSentenceCompletionPracticeItem,
  markCurrentSentencePublicIdCompleted,
  syncCompletedSentencePublicIdsFromProgress,
  getCheckpointSnapshot,
} = usePracticeResumeProgress({
  chapterPublicId,
  practiceMode,
  segmentedPracticeEnabled,
  sentences,
  practiceItems,
  chapterProgress,
  completedSentencePublicIds,
  currentPracticeItem,
  currentSourceSentenceIndex,
  practiceItemIndex,
  showAnswer,
  elapsedSeconds,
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
const shouldAutoShowReadyPrompt = computed(
  () => !!currentSentence.value && !audioUnlocked.value && !practiceQuotaBlocked.value,
);
const readyPromptVisible = computed(
  () =>
    !practiceQuotaBlocked.value &&
    ((practiceDataReady.value && shouldAutoShowReadyPrompt.value) || learningContentVisible.value),
);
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
const ignoreCaseEnabled = computed(() => currentUser.value?.settings?.practice?.ignoreCase ?? true);
const ignorePersonNamesEnabled = computed(() => currentUser.value?.settings?.practice?.ignorePersonNames ?? false);
const autoShowAnswerAfter = computed(() => {
  const value = currentUser.value?.settings?.practice?.autoShowAnswerAfter;
  return value === undefined ? 3 : value;
});
const autoAddReviewAfter = computed(() => currentUser.value?.settings?.practice?.autoAddReviewAfter ?? null);
const shouldShowChineseHint = computed(() => practiceMode.value === 'translate' || practiceMode.value === 'puzzle');
const isListeningMode = computed(() => practiceMode.value === 'listening');

const {
  pageInactivePaused,
  setupEffectAudio,
  playSentence,
  replaySentence,
  playKeyTapFx,
  playSuccessFx,
  playErrorFx,
  playFinishFx,
  pauseAudio,
  resetAudioState,
  destroyAudio,
} = usePracticeAudio({
  audioUnlocked,
  currentAnswerText,
  ttsPlaybackOptions,
  manualReplayCount,
});

const {
  answerPreviewVisible,
  exitPromptVisible,
  pausePromptVisible,
  settingsVisible,
  resetPromptVisible,
  sentenceFeedbackVisible,
  modeSwitchPromptVisible,
  learningContentVisible,
  feedbackAckVisible,
  openExitPrompt: openExitPromptBase,
  closeExitPrompt: closeExitPromptBase,
  openPausePrompt: openPausePromptBase,
  closePausePrompt: closePausePromptBase,
  openResetPrompt,
  closeResetPrompt,
  openSentenceFeedback: openSentenceFeedbackBase,
  closeSentenceFeedback: closeSentenceFeedbackBase,
  closeFeedbackAck: closeFeedbackAckBase,
  toggleSettingsMenu,
  closeSettingsMenu,
  openLearningContent,
  handlePageInactive,
  handlePageActive,
  onGlobalPointerdown,
} = usePracticeUiState({
  audioUnlocked,
  summaryVisible,
  pageInactivePaused,
  pauseAudio,
  restoreTypingFocus,
});

function openExitPrompt() {
  openExitPromptBase();
}

function closeExitPrompt() {
  closeExitPromptBase();
}

function openPausePrompt() {
  openPausePromptBase();
}

function closePausePrompt() {
  closePausePromptBase();
}

function openSentenceFeedback() {
  feedbackError.value = '';
  openSentenceFeedbackBase();
}

function closeSentenceFeedback() {
  if (feedbackSubmitting.value) return;
  closeSentenceFeedbackBase();
}

function closeFeedbackAck() {
  feedbackAckText.value = '';
  closeFeedbackAckBase();
}

function normalizeWord(value: string) {
  const sanitized = value
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!?]/g, '');
  return ignoreCaseEnabled.value ? sanitized.toLowerCase() : sanitized;
}

function sanitizeReviewWord(value: string) {
  return value
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
}

function buildPracticeWordAttemptKey(itemIndex: number, wordIndex: number) {
  return `${itemIndex}:${wordIndex}`;
}

function buildPracticeReviewWordKey(itemIndex: number, word: string) {
  return `${itemIndex}:${sanitizeReviewWord(word).toLowerCase()}`;
}

function isIgnoredPracticeWord(token: string) {
  if (!ignorePersonNamesEnabled.value) return false;
  const meta = findWordMeta(token.replace(/[.,!?]+$/g, ''));
  return meta?.entType === 'PERSON' || meta?.entType === 'CARDINAL';
}

function getIgnoredWordIndexes() {
  return words.value
    .map((word, index) => (isIgnoredPracticeWord(word) ? index : -1))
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

function isDailyQuotaExceededError(error: unknown) {
  const maybeError = error as {
    response?: { status?: number; data?: { message?: string } };
    message?: string;
  };
  const status = maybeError?.response?.status;
  const message = maybeError?.response?.data?.message || maybeError?.message || '';
  return status === 403 && /练习时长上限|每日练习时长|开通VIP/.test(message);
}

function isAuthSessionInvalidError(error: unknown) {
  const maybeError = error as {
    response?: { status?: number; data?: { message?: string } };
    message?: string;
  };
  const status = maybeError?.response?.status;
  const message = maybeError?.response?.data?.message || maybeError?.message || '';
  return status === 401 || /未登录|登录已失效|其他设备登录/.test(message);
}

function lockPracticeByQuota(error: unknown) {
  if (practiceQuotaBlocked.value) return;
  const maybeError = error as { response?: { data?: { message?: string } }; message?: string };
  quotaLimitMessage.value =
    maybeError?.response?.data?.message ||
    maybeError?.message ||
    '今日练习时长已用尽，当前练习已暂停。开通VIP可解锁不限时练习。';
  practiceQuotaBlocked.value = true;
  quotaLimitModalVisible.value = true;
  learningContentVisible.value = false;
  audioUnlocked.value = false;
  closeSettingsMenu();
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
    const durationSeconds = calculateUnsyncedPracticeSeconds(
      elapsedSeconds.value,
      lastPersistedElapsedSeconds.value,
    );
    await touchChapterProgress(
      chapterPublicId.value,
      practiceMode.value,
      elapsedSeconds.value,
      snapshot.nextSentenceIndex,
      snapshot.nextPracticeItemIndex,
      false,
      Array.from(completedSentencePublicIds.value),
      undefined,
      durationSeconds,
    );
    lastPersistedElapsedSeconds.value = elapsedSeconds.value;
    lastPersistedCheckpointKey = snapshot.checkpointKey;
    mergeChapterProgressCheckpoint(snapshot.nextPracticeItemIndex, snapshot.nextSentenceIndex);
  } catch (error) {
    if (isDailyQuotaExceededError(error)) {
      lockPracticeByQuota(error);
      return;
    }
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
  try {
    const durationSeconds = calculateUnsyncedPracticeSeconds(
      elapsedSeconds.value,
      lastPersistedElapsedSeconds.value,
    );
    await reportChapterCompletion(
      chapterPublicId.value,
      practiceMode.value,
      elapsedSeconds.value,
      snapshot.nextSentenceIndex,
      snapshot.nextPracticeItemIndex,
      false,
      Array.from(completedSentencePublicIds.value),
      undefined,
      durationSeconds,
    );
    lastPersistedElapsedSeconds.value = elapsedSeconds.value;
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
  } catch (error) {
    if (isDailyQuotaExceededError(error)) {
      lockPracticeByQuota(error);
    }
    chapterCompletionReported.value = false;
  }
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
    if (!isIgnoredPracticeWord(words.value[index])) return index;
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
  if (practiceQuotaBlocked.value) return;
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
  if (practiceQuotaBlocked.value) return;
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
  if (practiceQuotaBlocked.value) return;
  if (!audioUnlocked.value || showAnswer.value || !isPuzzleMode.value) return;
  puzzleSelectedTokenIds.value = [];
  puzzleAvailableTokenIds.value = [...puzzleShuffledTokenIds.value];
  puzzleError.value = false;
}

function submitPuzzleAnswer() {
  if (practiceQuotaBlocked.value) return;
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
  inputWords.value = words.value.map((word, index) => (isIgnoredPracticeWord(word) ? word : ''));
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
  wrongWordTryMap.value = {};
  skippedCount.value = 0;
  currentStreak.value = 0;
  maxStreak.value = 0;
  totalChecks.value = 0;
  const persistedSeconds = chapterProgress.value?.totalPracticeSeconds ?? 0;
  elapsedSeconds.value = persistedSeconds;
  lastPersistedElapsedSeconds.value = persistedSeconds;
  lastPersistedCheckpointKey = '';
  pendingProgressPersist = false;
  isPersistingProgress = false;
  score.value = 0;
  summaryVisible.value = false;
  summaryShownAt.value = 0;
  chapterCompletionReported.value = false;
  reviewRecordedWordKeys.value = new Set();
  reviewPendingWordKeys.value = new Set();
  clearReviewAddedIndicators();
  resetForSentence();
}

function resetPracticeTimerForNewRound() {
  elapsedSeconds.value = 0;
  lastPersistedElapsedSeconds.value = 0;
  if (chapterProgress.value) {
    chapterProgress.value.totalPracticeSeconds = 0;
  }
}

function syncInitialSentenceIndex() {
  practiceItemIndex.value = startMode.value === 'resume' && canResumeFromCheckpoint.value ? resumePracticeItemIndex.value : 0;
}

function rememberLastPracticeMode() {
  persistLastPracticeMode(chapterPublicId.value, practiceMode.value);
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
  practiceQuotaBlocked.value = false;
  quotaLimitModalVisible.value = false;
  quotaLimitMessage.value = '';

  // 进入练习页后再次做一次配额校验，防止路由守卫与真实进入间的竞态窗口。
  try {
    const quota = await getPracticeQuotaStatus();
    if (quota.dailyQuotaEnabled && quota.exceeded) {
      lockPracticeByQuota({
        response: {
          status: 403,
          data: { message: quota.message || '今日练习时长已用尽，当前无法继续练习。' },
        },
      });
      practiceDataReady.value = true;
      return;
    }
  } catch (error) {
    if (isAuthSessionInvalidError(error)) {
      practiceDataReady.value = true;
      return;
    }
    if (isDailyQuotaExceededError(error)) {
      lockPracticeByQuota(error);
      practiceDataReady.value = true;
      return;
    }
  }

  resetAudioState();
  sentences.value = await getChapterSentences(publicId);
  await resolveLessonNavigation();
  await loadCurrentChapterProgress();
  resetPractice();
  syncInitialSentenceIndex();
  resetForSentence();
  practiceDataReady.value = true;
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

async function persistExitPracticeProgress() {
  if (practiceQuotaBlocked.value) return;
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
      lastPersistedElapsedSeconds.value,
      snapshot.nextSentenceIndex,
      snapshot.nextPracticeItemIndex,
      false,
      Array.from(completedSentencePublicIds.value),
    );
    lastPersistedCheckpointKey = snapshot.checkpointKey;
    mergeChapterProgressCheckpoint(snapshot.nextPracticeItemIndex, snapshot.nextSentenceIndex);
  } catch (error) {
    if (isDailyQuotaExceededError(error)) {
      lockPracticeByQuota(error);
      return;
    }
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
  if (practiceQuotaBlocked.value) return;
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

function setAnswerDisplayStyle(value: PracticeAnswerDisplayStyle) {
  setPracticeSettings({ answerDisplayStyle: value });
  queuePersistPracticeSettingsToUser();
}

function setPracticePageTheme(value: PracticePageTheme) {
  setPracticeSettings({ theme: value });
  queuePersistPracticeSettingsToUser();
}

function setAutoPlayCount(value: number) {
  setPracticeSettings({ autoPlayCount: value });
  queuePersistPracticeSettingsToUser();
}

function setCorrectReplayCount(value: number) {
  setPracticeSettings({ correctReplayCount: value });
  queuePersistPracticeSettingsToUser();
}

function cycleAutoPlayCount() {
  const next = autoPlayCount.value >= 3 ? 0 : autoPlayCount.value + 1;
  setAutoPlayCount(next);
}

function cycleCorrectReplayCount() {
  const next = correctReplayCount.value >= 3 ? 0 : correctReplayCount.value + 1;
  setCorrectReplayCount(next);
}

function setSegmentedPracticePreference(nextValue: boolean) {
  setPracticeSettings({ segmented: nextValue });
  queuePersistPracticeSettingsToUser();
  void toggleSegmentedPractice(nextValue);
}

function setTtsRate(event: Event) {
  const target = event.target as HTMLInputElement | null;
  setPronunciationPreference({ ttsRate: Number(target?.value || 0) });
  queuePersistPracticeSettingsToUser();
}

function setTtsVoice(event: Event) {
  const target = event.target as HTMLSelectElement | null;
  const voice = String(target?.value || '').trim();
  if (!voice) return;
  setPronunciationPreference({ ttsVoice: voice });
  queuePersistPracticeSettingsToUser();
}

function setTtsVolume(event: Event) {
  const target = event.target as HTMLInputElement | null;
  setPronunciationPreference({ ttsVolume: Number(target?.value || 100) });
  queuePersistPracticeSettingsToUser();
}

function previewSettingsVoice() {
  void playSentence();
}

function handlePracticeSettingsSegmentedChange(event: Event) {
  const target = event.target as HTMLInputElement | null;
  setSegmentedPracticePreference(Boolean(target?.checked));
}

function togglePracticeSettingsSegmented() {
  setSegmentedPracticePreference(!segmentedPracticeEnabled.value);
}

function patchPracticeSettingsLocally(
  patch: Partial<{
    ignoreCase: boolean;
    ignorePersonNames: boolean;
    autoShowAnswerAfter: number | null;
    autoAddReviewAfter: number | null;
  }>,
) {
  const user = currentUser.value;
  if (!user) return;
  const nextSettings = {
    ...(user.settings || {}),
    practice: {
      ...(user.settings?.practice || {}),
      ...patch,
    },
  };
  user.settings = nextSettings;
  if (patch.ignoreCase !== undefined) user.ignoreCase = patch.ignoreCase;
  if (patch.ignorePersonNames !== undefined) user.ignorePersonNames = patch.ignorePersonNames;
  if (patch.autoShowAnswerAfter !== undefined) user.autoShowAnswerAfter = patch.autoShowAnswerAfter;
  if (patch.autoAddReviewAfter !== undefined) user.autoAddReviewAfter = patch.autoAddReviewAfter;
}

function handleIgnoreCaseChange(event: Event) {
  const target = event.target as HTMLInputElement | null;
  const nextValue = Boolean(target?.checked);
  patchPracticeSettingsLocally({ ignoreCase: nextValue });
  queuePersistPracticeSettingsToUser({ immediate: true, overrides: { ignoreCase: nextValue } });
}

function handleIgnorePersonNamesChange(event: Event) {
  const target = event.target as HTMLInputElement | null;
  const nextValue = Boolean(target?.checked);
  patchPracticeSettingsLocally({ ignorePersonNames: nextValue });
  queuePersistPracticeSettingsToUser({ immediate: true, overrides: { ignorePersonNames: nextValue } });
}

function toggleIgnoreCase() {
  const nextValue = !ignoreCaseEnabled.value;
  patchPracticeSettingsLocally({ ignoreCase: nextValue });
  queuePersistPracticeSettingsToUser({ immediate: true, overrides: { ignoreCase: nextValue } });
}

function toggleIgnorePersonNames() {
  const nextValue = !ignorePersonNamesEnabled.value;
  patchPracticeSettingsLocally({ ignorePersonNames: nextValue });
  queuePersistPracticeSettingsToUser({ immediate: true, overrides: { ignorePersonNames: nextValue } });
}

function setAutoShowAnswerAfter(value: number | null) {
  patchPracticeSettingsLocally({ autoShowAnswerAfter: value });
  queuePersistPracticeSettingsToUser({ immediate: true, overrides: { autoShowAnswerAfter: value } });
}

function setAutoAddReviewAfter(value: number | null) {
  patchPracticeSettingsLocally({ autoAddReviewAfter: value });
  queuePersistPracticeSettingsToUser({ immediate: true, overrides: { autoAddReviewAfter: value } });
}

function cycleAutoShowAnswerAfter() {
  const values = practiceThresholdOptions.map((item) => item.value);
  const current = autoShowAnswerAfter.value;
  const idx = values.findIndex((item) => {
    if (item == null && current == null) return true;
    return String(item) === String(current);
  });
  const next = values[(idx + 1 + values.length) % values.length];
  setAutoShowAnswerAfter(next);
}

function cycleAutoAddReviewAfter() {
  const values = practiceThresholdOptions.map((item) => item.value);
  const current = autoAddReviewAfter.value;
  const idx = values.findIndex((item) => {
    if (item == null && current == null) return true;
    return String(item) === String(current);
  });
  const next = values[(idx + 1 + values.length) % values.length];
  setAutoAddReviewAfter(next);
}

function handleSetFontFamily(value: 'system' | 'anonymouspro') {
  setFontFamily(value);
  queuePersistPracticeSettingsToUser();
}

function setChapterProgressIndexByMode(mode: PracticeMode, index: number) {
  if (!chapterProgress.value) return;
  if (mode === 'translate') {
    chapterProgress.value.translatePracticeItemIndex = index;
  } else if (mode === 'dictation') {
    chapterProgress.value.dictationPracticeItemIndex = index;
  } else if (mode === 'puzzle') {
    chapterProgress.value.puzzlePracticeItemIndex = index;
  } else {
    chapterProgress.value.listeningPracticeItemIndex = index;
  }
}

function restoreTypingFocus() {
  if (!audioUnlocked.value || showAnswer.value || summaryVisible.value) return;
  nextTick(() => rowRef.value?.focusWord(activeWordIndex.value));
}

const {
  closeLearningContent,
  startFromReadyPrompt,
  requestPracticeModeSwitch,
  closeModeSwitchPrompt,
  confirmPracticeModeSwitch,
  toggleSegmentedPractice,
  handleSegmentedToggleChange,
  confirmResetProgress,
} = usePracticeSessionFlow({
  chapterPublicId,
  practiceMode,
  segmentedPracticeEnabled,
  canUseSegmentedPractice,
  startMode,
  readyPromptHasProgress,
  hasCompletedAllSentences,
  canResumeFromCheckpoint,
  resumePracticeItemIndex,
  audioUnlocked,
  learningContentVisible,
  modeSwitchPromptVisible,
  pendingSwitchMode,
  resetPromptVisible,
  answerPreviewVisible,
  forcedRevealMistakes,
  solvedCurrentSentence,
  showAnswer,
  practiceItemIndex,
  completedSentencePublicIds,
  chapterProgress,
  currentProgressTrackKey,
  elapsedSeconds,
  lastPersistedElapsedSecondsRef: lastPersistedElapsedSeconds,
  currentPracticeItem,
  currentSentencePublicId: computed(() => currentPracticeItem.value?.sentencePublicId || currentSentence.value?.publicId || ''),
  practiceItems,
  isListeningMode,
  autoPlayCount,
  setPracticeSettings,
  setChapterProgressIndexByMode,
  resetProgressByModeApi: async (mode) => {
    await resetChapterProgress(chapterPublicId.value, mode, false).catch(() => undefined);
  },
  updatePracticeLaunchForChapter,
  replacePracticeRoute: () =>
    router.replace({
      name: 'practice',
      params: { chapterPublicId: chapterPublicId.value },
    }),
  resetForSentence,
  resetPractice,
  resetPracticeTimerForNewRound,
  syncInitialSentenceIndex,
  enterListeningModeItem,
  playSentence,
  restoreTypingFocus,
});

function toggleAnswerPreview() {
  if (practiceQuotaBlocked.value) return;
  if (!audioUnlocked.value || !currentSentence.value || showAnswer.value) return;
  answerPreviewVisible.value = !answerPreviewVisible.value;
}

function skipSegmentedPartsForCurrentSentence() {
  if (practiceQuotaBlocked.value) return;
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

function playCorrectAnswerOnce() {
  if (!audioUnlocked.value) return;
  if (isListeningMode.value) return;
  if (correctReplayCount.value <= 0) return;
  window.setTimeout(() => {
    void playSentence({ count: correctReplayCount.value });
  }, 120);
}

function showReviewAddedIndicator(reviewKey: string) {
  const visible = new Set(reviewVisibleWordKeys.value);
  visible.add(reviewKey);
  reviewVisibleWordKeys.value = visible;

  const existingTimer = reviewVisibilityTimers.get(reviewKey);
  if (existingTimer) window.clearTimeout(existingTimer);
  reviewVisibilityTimers.set(
    reviewKey,
    window.setTimeout(() => {
      const nextVisible = new Set(reviewVisibleWordKeys.value);
      nextVisible.delete(reviewKey);
      reviewVisibleWordKeys.value = nextVisible;
      reviewVisibilityTimers.delete(reviewKey);
    }, 3000),
  );
}

function clearReviewAddedIndicators() {
  for (const timerId of reviewVisibilityTimers.values()) {
    window.clearTimeout(timerId);
  }
  reviewVisibilityTimers.clear();
  reviewVisibleWordKeys.value = new Set();
}

async function maybeRecordReviewWord(wordIndex: number, wrongCount: number) {
  const threshold = autoAddReviewAfter.value;
  if (!threshold || wrongCount < threshold) return;

  const rawWord = words.value[wordIndex] || '';
  const word = sanitizeReviewWord(rawWord);
  if (!word || isIgnoredPracticeWord(rawWord)) return;

  const reviewKey = buildPracticeReviewWordKey(practiceItemIndex.value, word);
  if (reviewRecordedWordKeys.value.has(reviewKey) || reviewPendingWordKeys.value.has(reviewKey)) return;

  const pending = new Set(reviewPendingWordKeys.value);
  pending.add(reviewKey);
  reviewPendingWordKeys.value = pending;

  try {
    await recordReviewWord(word, findWordMeta(word)?.meaning || null, wrongCount, currentPracticeItem.value?.sentencePublicId);
    const recorded = new Set(reviewRecordedWordKeys.value);
    recorded.add(reviewKey);
    reviewRecordedWordKeys.value = recorded;
    showReviewAddedIndicator(reviewKey);
  } catch {
    // Failed requests remain eligible for retry on the next wrong attempt.
  } finally {
    const nextPending = new Set(reviewPendingWordKeys.value);
    nextPending.delete(reviewKey);
    reviewPendingWordKeys.value = nextPending;
  }
}

function checkWord(index: number) {
  if (practiceQuotaBlocked.value) return;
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
      if (isIgnoredPracticeWord(targetWord)) return -1;
      const typed = normalizeWord(inputWords.value[wordIndex] || '');
      const target = normalizeWord(targetWord);
      return typed !== target ? wordIndex : -1;
    })
    .filter((index) => index !== -1);

  if (wrongIndexes.length) {
    const currentTryCount = sentenceTryMap.value[practiceItemIndex.value] || 0;
    const wrongSet = new Set(wrongIndexes);
    correctWordIndexes.value = words.value
      .map((_, wordIndex) => wordIndex)
      .filter((wordIndex) => !wrongSet.has(wordIndex) && !isIgnoredPracticeWord(words.value[wordIndex]));
    for (const wordIndex of wrongIndexes) {
      const attemptKey = buildPracticeWordAttemptKey(practiceItemIndex.value, wordIndex);
      const nextWrongCount = (wrongWordTryMap.value[attemptKey] || 0) + 1;
      wrongWordTryMap.value[attemptKey] = nextWrongCount;
      void maybeRecordReviewWord(wordIndex, nextWrongCount);
    }
    for (const wordIndex of correctWordIndexes.value) {
      delete wrongWordTryMap.value[buildPracticeWordAttemptKey(practiceItemIndex.value, wordIndex)];
    }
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

const {
  nextSentence,
  prevSentence,
  handleSpaceWord,
  handleBackspaceEmpty,
  handleInputWord,
  handleActivateWord,
} = usePracticeInputFlow({
  showAnswer,
  summaryVisible,
  practiceItemIndex,
  practiceItems,
  solvedCurrentSentence,
  skippedCount,
  currentStreak,
  wrongWordIndexes,
  correctWordIndexes,
  inputWords,
  activeWordIndex,
  words,
  rowRef,
  playKeyTapFx,
  checkWord,
  onAfterNextSentence: () => {
    if ((isListeningMode.value || isPuzzleMode.value) && solvedCurrentSentence.value) {
      void reportChapterCompletionIfReady();
    }
  },
  onBeforeSummaryOpen: () => maybeReportChapterCompletionForPassiveMode(),
  onSummaryOpened: () => {
    summaryShownAt.value = Date.now();
  },
  findNextEditableWordIndex,
});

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
  if (practiceQuotaBlocked.value) return;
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
  if (practiceQuotaBlocked.value) return;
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
  void getTencentTtsVoices()
    .then((voices) => {
      if (!voices.length) return;
      ttsVoiceOptions.value = voices;
      if (!voices.some((item) => item.value === pronunciation.value.ttsVoice)) {
        setPronunciationPreference({ ttsVoice: voices[0].value });
        queuePersistPracticeSettingsToUser();
      }
    })
    .catch(() => undefined);
  capturePracticeThemeSnapshot();
  applyPracticeScopedRootTheme();
  completedSentenceIndexes.value = new Set();
  firstHitSentenceIndexes.value = new Set();
  sentenceTryMap.value = {};
  wrongWordTryMap.value = {};
  skippedCount.value = 0;
  currentStreak.value = 0;
  maxStreak.value = 0;
  totalChecks.value = 0;
  manualReplayCount.value = 0;
  summaryVisible.value = false;
  summaryShownAt.value = 0;
  score.value = 0;
  chapterCompletionReported.value = false;
  reviewRecordedWordKeys.value = new Set();
  reviewPendingWordKeys.value = new Set();
  clearReviewAddedIndicators();
  setupEffectAudio();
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
    if (practiceQuotaBlocked.value) return;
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

watch(
  () => currentUser.value?.settings,
  (settings) => {
    if (!settings || practiceSettingsHydratedFromUser.value) return;
    const appearance = settings.appearance || {};
    const pronunciationSettings = settings.pronunciation || {};
    const practice = settings.practice || {};

    if (appearance.fontFamily === 'system' || appearance.fontFamily === 'anonymouspro') {
      setFontFamily(appearance.fontFamily);
    }
    setPracticeSettings({
      answerDisplayStyle: practice.answerDisplayStyle ?? practiceSettings.value.answerDisplayStyle,
      theme: practice.theme ?? practiceSettings.value.theme,
      autoPlayCount: typeof practice.autoPlayCount === 'number' ? practice.autoPlayCount : practiceSettings.value.autoPlayCount,
      correctReplayCount:
        typeof practice.correctReplayCount === 'number' ? practice.correctReplayCount : practiceSettings.value.correctReplayCount,
      segmented: typeof practice.segmented === 'boolean' ? practice.segmented : practiceSettings.value.segmented,
    });
    setPronunciationPreference({
      ttsVoice: pronunciationSettings.ttsVoice ?? pronunciation.value.ttsVoice,
      ttsRate: typeof pronunciationSettings.ttsRate === 'number' ? pronunciationSettings.ttsRate : pronunciation.value.ttsRate,
      ttsVolume: typeof pronunciationSettings.ttsVolume === 'number' ? pronunciationSettings.ttsVolume : pronunciation.value.ttsVolume,
    });
    practiceSettingsHydratedFromUser.value = true;
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown);
  window.removeEventListener('pointerdown', onGlobalPointerdown);
  window.removeEventListener('blur', handlePageInactive);
  window.removeEventListener('focus', handlePageActive);
  document.removeEventListener('visibilitychange', handlePageInactive);
  if (timer) window.clearInterval(timer);
  if (puzzleRevealTimer) window.clearTimeout(puzzleRevealTimer);
  if (persistPracticeSettingsTimer) window.clearTimeout(persistPracticeSettingsTimer);
  clearReviewAddedIndicators();
  if (reducedMotionMediaQuery && handleReducedMotionChange) {
    reducedMotionMediaQuery.removeEventListener('change', handleReducedMotionChange);
  }
  destroyAudio();
  restoreRootThemeFromSnapshot();
});
</script>

<template>
  <main class="practice-screen" :class="practiceThemeClass">
    <PracticeTopBar
      :chapter-title="currentChapter?.title || 'Chapter'"
      :current-index="currentSourceSentenceIndex"
      :total="sentences.length || 0"
      :elapsed-label="formatTime(elapsedSeconds)"
      :page-inactive-paused="pageInactivePaused"
      :current-mode="practiceMode"
      :mode-items="practiceModeMenuItems"
      :current-mode-item="currentPracticeModeMenuItem"
      :settings-visible="settingsVisible"
      :answer-display-style-options="answerDisplayStyleOptions"
      :answer-display-style="answerDisplayStyle"
      :practice-theme-options="practiceThemeOptions"
      :practice-theme="practicePageTheme"
      :tts-voice="pronunciation.ttsVoice"
      :tts-voice-options="ttsVoiceOptions"
      :tts-rate="pronunciation.ttsRate"
      :tts-volume="pronunciation.ttsVolume"
      :play-count-options="playCountOptions"
      :auto-play-count="autoPlayCount"
      :correct-replay-count="correctReplayCount"
      :can-use-segmented-practice="canUseSegmentedPractice"
      :segmented-practice-enabled="segmentedPracticeEnabled"
      :ignore-case="ignoreCaseEnabled"
      :ignore-person-names="ignorePersonNamesEnabled"
      :auto-show-answer-after="autoShowAnswerAfter"
      :auto-add-review-after="autoAddReviewAfter"
      :threshold-options="practiceThresholdOptions"
      :font-family="fontFamily"
      :progress-percent="progressPercent"
      :show-segmented-setting="false"
      @open-exit="openExitPrompt"
      @switch-mode="requestPracticeModeSwitch"
      @open-content="openLearningContent"
      @toggle-settings="toggleSettingsMenu"
      @set-answer-style="setAnswerDisplayStyle"
      @set-theme="setPracticePageTheme"
      @set-tts-voice="setTtsVoice"
      @set-tts-rate="setTtsRate"
      @set-tts-volume="setTtsVolume"
      @preview-voice="previewSettingsVoice"
      @set-auto-play-count="setAutoPlayCount"
      @set-correct-replay-count="setCorrectReplayCount"
      @cycle-auto-play-count="cycleAutoPlayCount"
      @cycle-correct-replay-count="cycleCorrectReplayCount"
      @toggle-segmented="togglePracticeSettingsSegmented"
      @change-segmented="handlePracticeSettingsSegmentedChange"
      @change-ignore-case="handleIgnoreCaseChange"
      @change-ignore-person-names="handleIgnorePersonNamesChange"
      @toggle-ignore-case="toggleIgnoreCase"
      @toggle-ignore-person-names="toggleIgnorePersonNames"
      @set-auto-show-answer-after="setAutoShowAnswerAfter"
      @set-auto-add-review-after="setAutoAddReviewAfter"
      @cycle-auto-show-answer-after="cycleAutoShowAnswerAfter"
      @cycle-auto-add-review-after="cycleAutoAddReviewAfter"
      @set-font-family="handleSetFontFamily"
      @open-pause="openPausePrompt"
      @open-reset="openResetPrompt"
    />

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

    <PracticeWorkspace
      ref="rowRef"
      v-model="inputWords"
      :has-content="Boolean(currentSentence)"
      :words="words"
      :active-index="activeWordIndex"
      :wrong-indexes="wrongWordIndexes"
      :review-added-indexes="reviewAddedWordIndexes"
      :readonly-indexes="getReadonlyWordIndexes()"
      :correction-indexes="showCorrectionRow ? wrongWordIndexes : []"
      :input-enabled="audioUnlocked && !showAnswer"
      :wrong-shake-nonce="wrongShakeNonce"
      :show-input="(!showAnswer || showCorrectionRow) && !isListeningMode && !isPuzzleMode"
      :show-inline-answer="showAnswer && !forcedRevealMistakes"
      :answer-preview-visible="answerPreviewVisible && (!showAnswer || forcedRevealMistakes)"
      :answer-items="answerDisplayItems"
      :answer-chinese-text="answerCardChineseText"
      :answer-overall-phonetic="overallPhonetic"
      :phonetic-mode="phoneticMode"
      :answer-sentence-text="answerCardSentenceText"
      :answer-grammar-units="answerCardGrammarUnits"
      :answer-display-style="answerDisplayStyle"
      :hint-text="displayChineseHint"
      :show-hint="!showAnswer && shouldShowChineseHint"
      empty-text="该章节暂无句子。"
      :show-prev="practiceItemIndex > 0"
      :show-next="practiceItemIndex < practiceItems.length - 1"
      :show-toggle-answer="!isListeningMode"
      :show-submit="!isListeningMode && !isPuzzleMode"
      @input-word="handleInputWord"
      @submit-word="checkWord"
      @space-word="handleSpaceWord"
      @backspace-empty="handleBackspaceEmpty"
      @activate-word="handleActivateWord"
      @request-start="startPracticeAudio(startMode)"
      @prev="prevSentence"
      @next="nextSentence"
      @replay="replaySentence"
      @toggle-answer="toggleAnswerPreview"
      @submit="checkWord(activeWordIndex)"
    >
      <template #stage-actions>
        <div class="practice-feedback-entry">
          <button
            type="button"
            class="practice-feedback-entry-btn"
            aria-label="错误反馈"
            @click="openSentenceFeedback"
          >
            <Icon icon="solar:flag-2-linear" class="text-base" />
            <span>错误反馈</span>
          </button>
        </div>
      </template>

      <template #before-input>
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
      </template>

      <template #after-stage>
        <PracticeSegmentStatus
          :visible="segmentedStatusMeta.visible"
          :current="segmentedStatusMeta.current"
          :total="segmentedStatusMeta.total"
          :can-skip="segmentedStatusMeta.canSkip"
          @skip="skipSegmentedPartsForCurrentSentence"
        />
      </template>
    </PracticeWorkspace>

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

    <div v-if="quotaLimitModalVisible" class="modal modal-open z-[190]">
      <div class="modal-box w-11/12 max-w-md rounded-2xl border border-warning/35 bg-base-100 p-0 shadow-2xl">
        <div class="border-b border-base-300 px-5 py-4">
          <h3 class="text-lg font-extrabold text-base-content">今日练习时长已用尽</h3>
          <p class="mt-2 text-sm leading-7 text-base-content/75">
            {{ quotaLimitMessage || '今日练习时长已用尽，当前已暂停练习。' }}
          </p>
        </div>
        <div class="flex justify-end gap-2 px-5 py-4">
          <button type="button" class="btn btn-ghost rounded-lg" @click="leaveToChapterList">返回课程列表</button>
          <button type="button" class="btn btn-primary rounded-lg" @click="leaveToHome">返回首页</button>
        </div>
      </div>
      <div class="modal-backdrop bg-black/50"></div>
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

    <div v-if="summaryVisible" class="summary-mask practice-summary-mask">
      <section ref="summaryModalRef" class="summary-modal practice-summary-modal">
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

.practice-feedback-entry {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 6;
}

.practice-feedback-entry-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 30%, transparent);
  border-radius: 999px;
  padding: 0 12px;
  color: color-mix(in srgb, var(--color-primary) 84%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-base-100) 88%, transparent);
  font-size: 12px;
  font-weight: 800;
  transition: transform 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
}

.practice-feedback-entry-btn:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--color-primary) 52%, transparent);
  background: color-mix(in srgb, var(--color-primary) 9%, var(--color-base-100));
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
  .practice-feedback-entry {
    top: 8px;
    right: 8px;
  }

  .practice-feedback-entry-btn {
    height: 30px;
    padding: 0 10px;
    font-size: 11px;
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
