<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { courseIdParamSchema } from '@english/schemas';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getCourse, getMyChapterProgress, resetChapterProgress } from '../api/content';
import type { ChapterProgress, Course, PracticeDifficulty, PracticeMode } from '../api/types';
import WebShell from '../components/WebShell.vue';
import { useTheme } from '../composables/useTheme';

const route = useRoute();
const router = useRouter();
const { resolvedTheme } = useTheme();
const isDarkTheme = computed(() => resolvedTheme.value === 'dark');
const course = ref<Course | null>(null);
const chapterProgress = ref<ChapterProgress[]>([]);
const startPromptVisible = ref(false);
const pendingChapterId = ref<number | null>(null);
const pendingDifficulty = ref<PracticeDifficulty>('advanced');
const pendingPracticeMode = ref<'translate' | 'dictation' | 'listening'>('translate');
const source = computed(() => (route.query.source === 'mine' ? 'mine' : 'market'));
const activeMenu = computed(() => (source.value === 'mine' ? 'mine' : 'market'));
const chapterCount = computed(() => course.value?.chapters?.length || 0);
const learnedChapterCount = computed(() => {
  return chapterProgress.value.filter((item) => item.completionCount > 0).length;
});
const totalPracticeSeconds = computed(() =>
  chapterProgress.value.reduce((total, item) => total + item.totalPracticeSeconds, 0),
);
const progressPercent = computed(() => {
  if (!chapterCount.value) return 0;
  return Math.max(0, Math.round((learnedChapterCount.value / chapterCount.value) * 100));
});
const orderedChapters = computed(() =>
  [...(course.value?.chapters || [])]
    .sort((a, b) => a.order - b.order || a.id - b.id)
    .map((chapter) => ({
      ...chapter,
      userProgress: chapterProgress.value.find((item) => item.chapterId === chapter.id) || null,
    })),
);
const recentPracticeChapterId = computed(() => {
  const latest = [...chapterProgress.value].sort((a, b) => {
    const timeDiff = new Date(b.lastPracticedAt).getTime() - new Date(a.lastPracticedAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.chapterId - a.chapterId;
  })[0];
  return latest?.chapterId ?? null;
});
const recentPracticeAt = computed(() => {
  const latest = [...chapterProgress.value].sort((a, b) => {
    const timeDiff = new Date(b.lastPracticedAt).getTime() - new Date(a.lastPracticedAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.chapterId - a.chapterId;
  })[0];
  return latest?.lastPracticedAt || null;
});
const recentPracticeChapter = computed(() => {
  if (!recentPracticeChapterId.value) return null;
  return orderedChapters.value.find((chapter) => chapter.id === recentPracticeChapterId.value) || null;
});
const pendingChapter = computed(() => {
  if (!pendingChapterId.value) return null;
  return orderedChapters.value.find((chapter) => chapter.id === pendingChapterId.value) || null;
});
const pendingChapterProgress = computed(() => {
  if (!pendingChapterId.value) return null;
  return chapterProgress.value.find((item) => item.chapterId === pendingChapterId.value) || null;
});
function difficultyProgressIndex(
  progress: ChapterProgress | null | undefined,
  practiceMode: PracticeMode,
  difficulty: PracticeDifficulty,
) {
  if (!progress) return 0;
  if (practiceMode === 'translate') {
    if (difficulty === 'beginner') return progress.translateBeginnerPracticeItemIndex || 0;
    if (difficulty === 'intermediate') return progress.translateIntermediatePracticeItemIndex || 0;
    return progress.translateAdvancedPracticeItemIndex || 0;
  }
  if (practiceMode === 'dictation') {
    if (difficulty === 'beginner') return progress.dictationBeginnerPracticeItemIndex || 0;
    if (difficulty === 'intermediate') return progress.dictationIntermediatePracticeItemIndex || 0;
    return progress.dictationAdvancedPracticeItemIndex || 0;
  }
  if (difficulty === 'beginner') return progress.listeningBeginnerPracticeItemIndex || 0;
  if (difficulty === 'intermediate') return progress.listeningIntermediatePracticeItemIndex || 0;
  return progress.listeningAdvancedPracticeItemIndex || 0;
}

function defaultDifficultyForMode(progress: ChapterProgress | null | undefined, practiceMode: PracticeMode): PracticeDifficulty {
  const advancedIndex = difficultyProgressIndex(progress, practiceMode, 'advanced');
  if (advancedIndex > 0) return 'advanced';
  const intermediateIndex = difficultyProgressIndex(progress, practiceMode, 'intermediate');
  if (intermediateIndex > 0) return 'intermediate';
  const beginnerIndex = difficultyProgressIndex(progress, practiceMode, 'beginner');
  if (beginnerIndex > 0) return 'beginner';
  return 'advanced';
}

const pendingDifficultyProgressIndex = computed(() =>
  difficultyProgressIndex(pendingChapterProgress.value, pendingPracticeMode.value, pendingDifficulty.value),
);
const pendingCanResume = computed(() => {
  const progress = pendingChapterProgress.value;
  if (!progress) return false;
  return pendingDifficultyProgressIndex.value > 0;
});
const pendingHasAnyProgress = computed(() => {
  const progress = pendingChapterProgress.value;
  if (!progress) return false;
  return (
    difficultyProgressIndex(progress, pendingPracticeMode.value, 'beginner') > 0 ||
    difficultyProgressIndex(progress, pendingPracticeMode.value, 'intermediate') > 0 ||
    difficultyProgressIndex(progress, pendingPracticeMode.value, 'advanced') > 0
  );
});
const difficultyOptions: Array<{
  label: string;
  value: PracticeDifficulty;
  caption: string;
  detail: string;
  icon: string;
}> = [
  {
    label: '初级',
    value: 'beginner',
    caption: '句子 + 语块 + 组合语块 + 短语单词',
    detail: '适合刚接触章节内容时逐层拆解练习。',
    icon: 'solar:rocket-2-linear',
  },
  {
    label: '中级',
    value: 'intermediate',
    caption: '句子 + 语块 + 组合语块',
    detail: '保留结构化练习，减少单词级拆分。',
    icon: 'solar:medal-ribbons-star-linear',
  },
  {
    label: '高级',
    value: 'advanced',
    caption: '仅练整句',
    detail: '保持当前完整句子听写体验。',
    icon: 'solar:crown-linear',
  },
];
const practiceModeOptions: Array<{
  label: string;
  value: 'translate' | 'dictation' | 'listening';
  summary: string;
  icon: string;
}> = [
  {
    label: '中译英模式',
    value: 'translate',
    summary: '根据提示组织英文表达',
    icon: 'solar:chat-round-line-linear',
  },
  {
    label: '听写模式',
    value: 'dictation',
    summary: '隐藏中文提示，边听边写强化句型',
    icon: 'solar:pen-2-linear',
  },
  {
    label: '听力模式',
    value: 'listening',
    summary: '直接显示答案并播放发音',
    icon: 'solar:music-note-4-linear',
  },
];
const selectedDifficultyOption = computed(
  () => difficultyOptions.find((item) => item.value === pendingDifficulty.value) || difficultyOptions[2],
);
const selectedPracticeModeOption = computed(
  () => practiceModeOptions.find((item) => item.value === pendingPracticeMode.value) || practiceModeOptions[0],
);

const courseId = computed(() => {
  const parsed = courseIdParamSchema.safeParse({ courseId: route.params.courseId });
  return parsed.success ? parsed.data.courseId : 0;
});

onMounted(async () => {
  if (!courseId.value) return;
  const [courseData, progressData] = await Promise.all([
    getCourse(courseId.value),
    getMyChapterProgress(courseId.value).catch(() => []),
  ]);
  course.value = courseData;
  chapterProgress.value = progressData;
});

function goPractice(chapterId: number, mode: 'restart' | 'resume') {
  closeStartPrompt();
  router.push({
    name: 'practice',
    params: { chapterId },
    query: {
      courseId: String(courseId.value),
      source: source.value,
      start: mode,
      difficulty: pendingDifficulty.value,
      mode: pendingPracticeMode.value,
    },
  });
}

async function resetAndRestart(chapterId: number) {
  await resetChapterProgress(chapterId, pendingPracticeMode.value);
  if (pendingChapterProgress.value) {
    if (pendingPracticeMode.value === 'translate') {
      pendingChapterProgress.value.translateBeginnerPracticeItemIndex = 0;
      pendingChapterProgress.value.translateIntermediatePracticeItemIndex = 0;
      pendingChapterProgress.value.translateAdvancedPracticeItemIndex = 0;
    } else if (pendingPracticeMode.value === 'dictation') {
      pendingChapterProgress.value.dictationBeginnerPracticeItemIndex = 0;
      pendingChapterProgress.value.dictationIntermediatePracticeItemIndex = 0;
      pendingChapterProgress.value.dictationAdvancedPracticeItemIndex = 0;
    } else {
      pendingChapterProgress.value.listeningBeginnerPracticeItemIndex = 0;
      pendingChapterProgress.value.listeningIntermediatePracticeItemIndex = 0;
      pendingChapterProgress.value.listeningAdvancedPracticeItemIndex = 0;
    }
  }
  pendingDifficulty.value = 'advanced';
  goPractice(chapterId, 'restart');
}

function openStartPrompt(chapterId: number) {
  pendingChapterId.value = chapterId;
  pendingPracticeMode.value = 'translate';
  pendingDifficulty.value = defaultDifficultyForMode(
    chapterProgress.value.find((item) => item.chapterId === chapterId) || null,
    'translate',
  );
  startPromptVisible.value = true;
}

function closeStartPrompt() {
  startPromptVisible.value = false;
  pendingChapterId.value = null;
}

function startPractice(chapterId: number) {
  openStartPrompt(chapterId);
}

watch([pendingPracticeMode, pendingChapterProgress], ([mode, progress]) => {
  if (!startPromptVisible.value) return;
  pendingDifficulty.value = defaultDifficultyForMode(progress, mode);
});

function backToSource() {
  if (window.history.length > 1) {
    router.back();
    return;
  }
  router.push({ name: source.value === 'mine' ? 'mine' : 'plaza' });
}

function isRecentlyLearned(index: number) {
  return orderedChapters.value[index]?.id === recentPracticeChapterId.value;
}

function continueLearning() {
  if (!recentPracticeChapter.value) return;
  openStartPrompt(recentPracticeChapter.value.id);
}

function formatPracticeTime(totalSeconds: number) {
  if (!totalSeconds) return '0分钟';
  if (totalSeconds < 60) return `${totalSeconds}秒`;
  if (totalSeconds < 3600) return `${Math.max(1, Math.round(totalSeconds / 60))}分钟`;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  return minutes > 0 ? `${hours}小时${minutes}分钟` : `${hours}小时`;
}

function formatRecentPracticeTime(value: string | null) {
  if (!value) return '暂无记录';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '暂无记录';
  const diff = Date.now() - date.getTime();
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < hour) {
    return `${Math.max(1, Math.floor(diff / minute))}分钟前`;
  }
  if (diff < day) {
    return `${Math.max(1, Math.floor(diff / hour))}小时前`;
  }
  if (diff < 7 * day) {
    return `${Math.max(1, Math.floor(diff / day))}天前`;
  }
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
</script>

<template>
  <WebShell
    :active-menu="activeMenu"
    content-class="flex-1 overflow-x-hidden px-3 pb-3 pt-0 md:px-4 md:pb-4 md:pt-0 xl:px-5 xl:pb-5 xl:pt-0"
  >
    <div class="-mx-3 md:-mx-4 xl:-mx-5 flex min-h-full flex-col">
      <div v-if="startPromptVisible && pendingChapter" class="modal modal-open">
        <div
          class="modal-box w-11/12 max-w-5xl overflow-hidden rounded-[1.8rem] border p-0 shadow-2xl"
          :class="
            isDarkTheme
              ? 'border-white/8 bg-slate-950 text-slate-50'
              : 'border-base-300/70 bg-base-100 text-base-content'
          "
        >
          <div class="relative flex h-[600px] flex-col md:flex-row">
            <button
              type="button"
              class="absolute right-6 top-6 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors"
              :class="
                isDarkTheme
                  ? 'text-slate-400 hover:bg-white/6 hover:text-slate-100'
                  : 'text-base-content/38 hover:bg-base-200 hover:text-base-content/70'
              "
              @click="closeStartPrompt"
            >
              <Icon icon="mdi:close" class="text-2xl" />
            </button>

            <aside
              class="flex w-full flex-col border-b p-7 md:w-[31%] md:border-b-0 md:border-r"
              :class="
                isDarkTheme
                  ? 'border-white/8 bg-[linear-gradient(180deg,rgba(41,55,78,0.98),rgba(27,37,56,0.98))]'
                  : 'border-[#ece6dc] bg-[#fdfaf5]'
              "
            >
              <div class="mb-6">
                <h3
                  class="text-2xl font-black tracking-tight"
                  :class="isDarkTheme ? 'text-slate-50' : 'text-slate-800'"
                >
                  选择练习模式
                </h3>
                <p
                  class="mt-1 text-sm font-medium"
                  :class="isDarkTheme ? 'text-slate-300/70' : 'text-slate-400'"
                >
                  Select Practice Mode
                </p>
              </div>

              <nav class="flex-grow space-y-4">
                <button
                  v-for="mode in practiceModeOptions"
                  :key="mode.value"
                  type="button"
                  class="w-full rounded-[1.4rem] border p-3.5 text-left transition-all duration-200"
                  :class="
                    pendingPracticeMode === mode.value
                      ? isDarkTheme
                        ? 'border-primary/65 bg-white/10 shadow-[0_14px_28px_rgba(0,0,0,0.2)]'
                        : 'border-primary/80 bg-white shadow-[0_12px_24px_rgba(247,134,49,0.12)]'
                      : isDarkTheme
                        ? 'border-white/8 bg-white/5 hover:border-primary/35 hover:bg-white/8 hover:shadow-[0_12px_24px_rgba(0,0,0,0.16)]'
                        : 'border-gray-100 bg-white hover:border-primary/30 hover:shadow-[0_12px_22px_rgba(15,23,42,0.08)]'
                  "
                  @click="pendingPracticeMode = mode.value"
                >
                  <div class="flex items-center gap-3.5">
                    <div
                      class="flex h-12 w-12 shrink-0 items-center justify-center rounded-[1rem] border transition-all"
                      :class="
                        pendingPracticeMode === mode.value
                          ? isDarkTheme
                            ? 'border-primary/18 bg-[linear-gradient(180deg,rgba(247,134,49,0.2),rgba(247,134,49,0.08))] text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
                            : 'border-primary/10 bg-[linear-gradient(180deg,rgba(247,134,49,0.16),rgba(247,134,49,0.06))] text-primary shadow-[0_10px_18px_rgba(247,134,49,0.12)]'
                          : isDarkTheme
                            ? 'border-white/6 bg-[linear-gradient(180deg,rgba(23,39,66,0.96),rgba(18,31,52,0.92))] text-slate-300/75'
                            : 'border-gray-100 bg-[linear-gradient(180deg,#f8fafc,#f1f5f9)] text-gray-400'
                      "
                    >
                      <Icon :icon="mode.icon" class="text-[1.6rem]" />
                    </div>

                    <div class="min-w-0 flex-1">
                      <h4
                        class="truncate text-[1.1rem] font-black tracking-tight"
                        :class="isDarkTheme ? 'text-slate-50' : 'text-gray-800'"
                      >
                        {{ mode.label }}
                      </h4>
                    </div>

                    <Icon
                      icon="solar:alt-arrow-right-linear"
                      class="text-xl"
                      :class="
                        pendingPracticeMode === mode.value
                          ? 'text-primary'
                          : isDarkTheme
                            ? 'text-slate-400/70'
                            : 'text-gray-300'
                      "
                    />
                  </div>
                </button>
              </nav>

              <div
                class="mt-6 rounded-[1.1rem] p-3.5 text-xs leading-6"
                :class="
                  isDarkTheme
                    ? 'bg-white/8 text-primary'
                    : 'bg-[#fff1ee] text-primary'
                "
              >
                {{
                  pendingCanResume
                    ? `当前难度有进度，你上次练到了第 ${pendingDifficultyProgressIndex + 1} 题，可以继续练习或重新开始。`
                    : pendingHasAnyProgress
                      ? '其他难度存在续练进度。若切换当前难度开始练习，将清空该章节所有难度的续练断点。'
                      : '当前章节还没有续练进度，确认难度后即可开始练习。'
                }}
              </div>
            </aside>

            <main
              class="flex flex-1 flex-col overflow-y-auto px-7 py-7 md:px-8 md:py-7"
              :class="
                isDarkTheme
                  ? 'bg-[linear-gradient(180deg,rgba(15,23,42,0.98),rgba(15,23,42,0.94))]'
                  : 'bg-white'
              "
            >
              <section>
                <div class="mb-5 flex flex-wrap items-center gap-3">
                  <span class="badge badge-primary rounded-full border-0 px-3 py-3 text-xs font-semibold shadow-sm">
                    {{ selectedPracticeModeOption.label }}
                  </span>
                  <span
                    class="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
                    :class="
                      isDarkTheme
                        ? 'bg-emerald-400/16 text-emerald-300'
                        : 'bg-[#eff6f3] text-[#3eb086]'
                    "
                  >
                    {{ pendingChapter.title }}
                  </span>
                </div>

                <h2
                  class="text-[2.7rem] font-black tracking-[-0.06em] md:text-[3rem]"
                  :class="isDarkTheme ? 'text-slate-50' : 'text-gray-800'"
                >
                  {{ selectedPracticeModeOption.label }}
                </h2>
                <p
                  class="mt-3 text-base font-medium leading-7 md:text-[1.05rem]"
                  :class="isDarkTheme ? 'text-slate-300/76' : 'text-gray-500'"
                >
                  {{ selectedPracticeModeOption.summary }}。{{ selectedDifficultyOption.detail }}
                </p>
              </section>

              <section class="mt-7">
                <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div
                    class="inline-flex items-center gap-2"
                    :class="isDarkTheme ? 'text-slate-300/80' : 'text-gray-600'"
                  >
                    <Icon icon="solar:graph-up-linear" class="text-lg" />
                    <span class="font-bold">选择难度</span>
                  </div>
                  <div class="text-sm font-medium">
                    <span class="font-bold text-primary">{{ selectedDifficultyOption.label }}</span>
                    <span
                      class="mx-2"
                      :class="isDarkTheme ? 'text-slate-500' : 'text-gray-300'"
                    >
                      ·
                    </span>
                    <span :class="isDarkTheme ? 'text-slate-300/70' : 'text-gray-400'">
                      {{ selectedDifficultyOption.caption }}
                    </span>
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <button
                    v-for="item in difficultyOptions"
                    :key="item.value"
                    type="button"
                    class="relative overflow-hidden rounded-[1.3rem] border p-4 text-left transition-all duration-200"
                    :class="
                      pendingDifficulty === item.value
                        ? isDarkTheme
                          ? 'border-primary/70 bg-[linear-gradient(180deg,rgba(247,134,49,0.12),rgba(255,255,255,0.03))] shadow-[0_18px_32px_rgba(0,0,0,0.22)]'
                          : 'border-primary bg-white shadow-lg shadow-primary/8'
                        : isDarkTheme
                          ? 'border-white/8 bg-white/5 hover:-translate-y-0.5 hover:border-primary/28 hover:bg-white/7 hover:shadow-[0_14px_26px_rgba(0,0,0,0.16)]'
                          : 'border-gray-200 bg-white hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_16px_28px_rgba(15,23,42,0.08)]'
                    "
                    @click="pendingDifficulty = item.value"
                  >
                    <div
                      class="pointer-events-none absolute inset-x-0 top-0 h-14 opacity-0 transition-opacity"
                      :class="
                        pendingDifficulty === item.value
                          ? isDarkTheme
                            ? 'opacity-100 bg-[radial-gradient(circle_at_top,rgba(247,134,49,0.24),transparent_70%)]'
                            : 'opacity-100 bg-[radial-gradient(circle_at_top,rgba(247,134,49,0.18),transparent_72%)]'
                          : ''
                      "
                    ></div>
                    <span
                      v-if="difficultyProgressIndex(pendingChapterProgress, pendingPracticeMode, item.value) > 0"
                      class="absolute right-4 top-4 inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none"
                      :class="
                        isDarkTheme
                          ? 'bg-primary/16 text-primary'
                          : 'bg-primary/10 text-primary'
                      "
                    >
                      有进度
                    </span>

                    <div class="relative flex h-full flex-col">
                      <div class="flex items-center gap-2.5">
                        <div
                          class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.9rem] border"
                          :class="
                            pendingDifficulty === item.value
                              ? isDarkTheme
                                ? 'border-primary/16 bg-primary/10 text-primary'
                                : 'border-primary/10 bg-primary/5 text-primary'
                              : isDarkTheme
                                ? 'border-white/6 bg-white/5 text-slate-300/75'
                                : 'border-gray-100 bg-gray-50 text-gray-400'
                          "
                        >
                          <Icon :icon="item.icon" class="text-[1.2rem]" />
                        </div>

                        <h4
                          class="text-[1.45rem] font-black tracking-tight"
                          :class="isDarkTheme ? 'text-slate-50' : 'text-gray-800'"
                        >
                          {{ item.label }}
                        </h4>
                      </div>
                      <p
                        class="mb-0 mt-3 min-h-[38px] text-xs leading-relaxed"
                        :class="isDarkTheme ? 'text-slate-300/58' : 'text-gray-400'"
                      >
                        {{ item.detail }}
                      </p>
                    </div>
                  </button>
                </div>
              </section>

              <footer class="mt-auto flex items-center justify-end gap-4 pt-5">
                <button
                  type="button"
                  class="px-6 py-3 text-base font-bold transition-colors"
                  :class="
                    isDarkTheme
                      ? 'text-slate-300/72 hover:text-slate-100'
                      : 'text-gray-500 hover:text-gray-800'
                  "
                  @click="closeStartPrompt"
                >
                  取消
                </button>

                <button
                  v-if="pendingCanResume"
                  type="button"
                  class="rounded-[1.2rem] border px-8 py-4 text-base font-bold transition-all"
                  :class="
                    isDarkTheme
                      ? 'border-primary/38 bg-transparent text-primary hover:bg-primary/10'
                      : 'border-primary/30 bg-white text-primary hover:bg-primary/5'
                  "
                  @click="goPractice(pendingChapter.id, 'restart')"
                >
                  重新开始
                </button>

                <button
                  type="button"
                  class="inline-flex items-center gap-3 rounded-[1.2rem] px-10 py-4 text-base font-black text-white shadow-lg transition-all active:scale-[0.98]"
                  :class="isDarkTheme ? 'bg-primary shadow-primary/25 hover:bg-primary/90' : 'bg-primary shadow-primary/30 hover:bg-primary/90'"
                  @click="
                    pendingCanResume
                      ? goPractice(pendingChapter.id, 'resume')
                      : pendingHasAnyProgress
                        ? resetAndRestart(pendingChapter.id)
                        : goPractice(pendingChapter.id, 'restart')
                  "
                >
                  <span>{{ pendingCanResume ? '继续练习' : pendingHasAnyProgress ? '重置并重新开始' : '开始练习' }}</span>
                  <span class="inline-flex rounded-full bg-white/20 p-1.5">
                    <Icon icon="solar:play-bold" class="text-lg" />
                  </span>
                </button>
              </footer>
            </main>
          </div>
        </div>
        <form method="dialog" class="modal-backdrop">
          <button type="button" @click="closeStartPrompt">关闭</button>
        </form>
      </div>

      <header class="sticky top-0 z-20 h-10 border-b border-base-300/70 bg-base-100/94 backdrop-blur">
        <div class="flex h-full items-center gap-3 px-2 md:px-3">
          <div class="flex min-w-0 items-center gap-2 md:gap-2.5">
            <button
              type="button"
              class="inline-flex h-8 min-h-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-base-content/72 transition hover:bg-base-200/80 hover:text-base-content focus:outline-none"
              @click="backToSource"
            >
              <Icon icon="solar:alt-arrow-left-linear" class="text-base" />
              <span>返回</span>
            </button>
            <div class="flex min-w-0 items-center gap-2">
              <p class="truncate text-sm font-black tracking-tight md:text-[15px]">{{ course?.title || '课程详情' }}</p>
              <span class="badge badge-outline rounded-full border-base-300/80 px-2 text-[10px] font-medium text-base-content/50">
                {{ chapterCount }} 个章节
              </span>
            </div>
          </div>
        </div>
      </header>

      <div class="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-3 p-4">
        <section class="overflow-hidden rounded-[12px] border border-base-300/70 bg-base-100 shadow-sm">
          <div class="grid gap-0 bg-base-100 xl:grid-cols-[220px_minmax(0,1fr)]">
            <div class="border-b border-base-300/60 bg-base-100 p-3.5 xl:border-b-0">
              <div
                class="relative flex h-full min-h-[136px] items-start overflow-hidden rounded-[12px] border border-white/40 p-4"
                :class="
                  course?.coverUrl
                    ? 'bg-base-200'
                    : 'bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.62),transparent_22%),radial-gradient(circle_at_bottom_left,rgba(247,134,49,0.22),transparent_34%),linear-gradient(145deg,rgba(255,224,207,0.95),rgba(255,248,240,0.94)_45%,rgba(146,228,215,0.92))]'
                "
              >
                <img
                  v-if="course?.coverUrl"
                  :src="course.coverUrl"
                  :alt="course.title"
                  class="absolute inset-0 h-full w-full object-cover"
                />
                <div v-if="course?.coverUrl" class="absolute inset-0 bg-gradient-to-t from-black/40 via-black/10 to-transparent"></div>
                <div class="relative z-10">
                  <h2 class="max-w-[9ch] text-[1.45rem] font-black leading-[1.02] tracking-[-0.05em] text-base-content">
                    {{ course?.title || '课程详情' }}
                  </h2>
                  <p v-if="!course?.coverUrl" class="mt-3 text-xs text-base-content/58">No cover image available</p>
                </div>
              </div>
            </div>

            <div class="bg-base-100 p-3.5">
              <div class="flex items-start justify-between gap-4">
                <div class="min-w-0 flex-1">
                <h1 class="text-[1.55rem] font-black leading-[1.02] tracking-[-0.05em] text-base-content md:text-[1.9rem]">
                  {{ course?.title || '课程详情' }}
                </h1>
                <p class="mt-2.5 max-w-4xl text-sm leading-6 text-base-content/66 md:text-[14px]">
                  {{ course?.description || '按章节完成句子听写、发音回放与逐句练习，适合循序渐进地建立听写和表达能力。' }}
                </p>
                </div>
                <button
                  v-if="recentPracticeChapter"
                  type="button"
                  class="btn btn-ghost btn-sm h-8 min-h-0 shrink-0 rounded-full px-3 text-sm font-medium normal-case text-primary hover:bg-primary/10"
                  @click="continueLearning"
                >
                  <Icon icon="solar:play-circle-linear" class="text-base" />
                  <span class="max-w-[20ch] truncate">继续学习 · {{ recentPracticeChapter.title }}</span>
                </button>
              </div>

              <div class="mt-5">
                <p class="text-[11px] uppercase tracking-[0.3em] text-base-content/42">学习进度</p>
                <div class="mt-2.5 h-2 w-full rounded-full bg-base-200">
                  <div
                    class="h-2 rounded-full bg-primary transition-all"
                    :style="{ width: `${progressPercent}%` }"
                  ></div>
                </div>
                <div class="mt-2.5 flex items-center justify-between text-[13px] font-semibold text-base-content/58">
                  <span>{{ learnedChapterCount }}/{{ chapterCount || 0 }}课程</span>
                  <span>{{ progressPercent }}%完成</span>
                </div>
                <div class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-base-content/66">
                  <div class="inline-flex items-center gap-2">
                    <Icon icon="solar:clock-circle-linear" class="text-base text-base-content/50" />
                    <span>累计练习时长</span>
                    <span class="font-semibold text-base-content/82">{{ formatPracticeTime(totalPracticeSeconds) }}</span>
                  </div>
                  <div class="inline-flex items-center gap-2">
                    <Icon icon="solar:calendar-mark-linear" class="text-base text-base-content/50" />
                    <span>最近学习时间</span>
                    <span class="font-semibold text-base-content/82">{{ formatRecentPracticeTime(recentPracticeAt) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="pb-4 pt-0">
          <div class="mb-4 flex items-center justify-between">
            <h2 class="text-base font-black tracking-tight text-base-content">课程大纲</h2>
          </div>

          <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <article
              v-for="(chapter, idx) in orderedChapters"
              :key="chapter.id"
              class="cursor-pointer overflow-hidden rounded-[12px] border border-base-300/70 bg-base-100 shadow-sm transition duration-200 hover:border-primary/40 hover:bg-primary/5 hover:shadow-sm"
              @click="startPractice(chapter.id)"
            >
              <div class="flex items-start justify-between gap-3 px-4 pb-2 pt-4">
                <div class="min-w-0">
                  <h3 class="line-clamp-1 text-[1.15rem] font-black leading-snug tracking-[-0.03em] text-base-content">
                    {{ chapter.title }}
                  </h3>
                </div>
                <div class="badge badge-primary rounded-full border-0 text-xs text-primary-content shadow-none">#{{ idx + 1 }}</div>
              </div>
              <div class="px-4 pb-4 pt-1">
                <p class="line-clamp-2 min-h-[2.75rem] text-sm leading-5 text-base-content/58">
                  {{ chapter.description || '按顺序完成本章节的句子听写与发音练习。' }}
                </p>
                <div class="mt-3 flex flex-wrap items-center gap-2">
                  <div
                    v-if="isRecentlyLearned(idx)"
                    class="inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
                  >
                    最近学习
                  </div>
                  <div class="inline-flex rounded-full bg-base-200 px-2.5 py-1 text-xs font-semibold text-base-content/70">
                    已完成 {{ chapter.userProgress?.completionCount || 0 }} 次
                  </div>
                </div>
                <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-base-content/54">
                  <div class="inline-flex items-center gap-1.5">
                    <Icon icon="solar:clock-circle-linear" class="text-sm" />
                    <span>{{ formatPracticeTime(chapter.userProgress?.totalPracticeSeconds || 0) }}</span>
                  </div>
                  <div class="inline-flex items-center gap-1.5">
                    <Icon icon="solar:calendar-mark-linear" class="text-sm" />
                    <span>{{ formatRecentPracticeTime(chapter.userProgress?.lastPracticedAt || null) }}</span>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>
      </div>
    </div>
  </WebShell>
</template>
