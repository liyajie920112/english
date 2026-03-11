<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { courseIdParamSchema } from '@english/schemas';
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getCourse, getMyChapterProgress, resetChapterProgress } from '../api/content';
import type { ChapterProgress, Course, PracticeDifficulty } from '../api/types';
import WebShell from '../components/WebShell.vue';
import { useAuth } from '../composables/useAuth';

const route = useRoute();
const router = useRouter();
const { currentUser } = useAuth();
const course = ref<Course | null>(null);
const chapterProgress = ref<ChapterProgress[]>([]);
const startPromptVisible = ref(false);
const pendingChapterId = ref<number | null>(null);
const pendingDifficulty = ref<PracticeDifficulty>('advanced');
const pendingPracticeMode = ref<'translate' | 'dictation' | 'listening'>('dictation');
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
function difficultyProgressIndex(progress: ChapterProgress | null | undefined, difficulty: PracticeDifficulty) {
  if (!progress) return 0;
  if (difficulty === 'beginner') return progress.beginnerPracticeItemIndex || 0;
  if (difficulty === 'intermediate') return progress.intermediatePracticeItemIndex || 0;
  return progress.advancedPracticeItemIndex || 0;
}

const pendingDifficultyProgressIndex = computed(() =>
  difficultyProgressIndex(pendingChapterProgress.value, pendingDifficulty.value),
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
    (progress.beginnerPracticeItemIndex || 0) > 0 ||
    (progress.intermediatePracticeItemIndex || 0) > 0 ||
    (progress.advancedPracticeItemIndex || 0) > 0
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
    icon: 'solar:layers-minimalistic-linear',
  },
  {
    label: '中级',
    value: 'intermediate',
    caption: '句子 + 语块 + 组合语块',
    detail: '保留结构化练习，减少单词级拆分。',
    icon: 'solar:widget-4-linear',
  },
  {
    label: '高级',
    value: 'advanced',
    caption: '仅练整句',
    detail: '保持当前完整句子听写体验。',
    icon: 'solar:document-text-linear',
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
    summary: '边听边写强化句型',
    icon: 'solar:pen-2-linear',
  },
  {
    label: '听力模式',
    value: 'listening',
    summary: '聚焦整句听辨能力',
    icon: 'solar:music-note-4-linear',
  },
];
const selectedDifficultyOption = computed(
  () => difficultyOptions.find((item) => item.value === pendingDifficulty.value) || difficultyOptions[2],
);
const selectedPracticeModeOption = computed(
  () => practiceModeOptions.find((item) => item.value === pendingPracticeMode.value) || practiceModeOptions[1],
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
    },
  });
}

async function resetAndRestart(chapterId: number) {
  await resetChapterProgress(chapterId);
  if (pendingChapterProgress.value) {
    pendingChapterProgress.value.beginnerPracticeItemIndex = 0;
    pendingChapterProgress.value.intermediatePracticeItemIndex = 0;
    pendingChapterProgress.value.advancedPracticeItemIndex = 0;
    pendingChapterProgress.value.currentPracticeItemIndex = 0;
    pendingChapterProgress.value.currentSentenceIndex = 0;
  }
  goPractice(chapterId, 'restart');
}

function openStartPrompt(chapterId: number) {
  pendingChapterId.value = chapterId;
  pendingDifficulty.value = currentUser.value?.practiceDifficulty ?? 'advanced';
  pendingPracticeMode.value = 'dictation';
  startPromptVisible.value = true;
}

function closeStartPrompt() {
  startPromptVisible.value = false;
  pendingChapterId.value = null;
}

function startPractice(chapterId: number) {
  openStartPrompt(chapterId);
}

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
        <div class="modal-box w-11/12 max-w-5xl overflow-hidden rounded-[1.35rem] border border-base-300/70 bg-base-100 p-0 shadow-2xl">
          <div class="grid min-h-[520px] lg:grid-cols-[280px_minmax(0,1fr)]">
            <aside class="border-b border-base-300/70 bg-base-200/45 p-5 lg:border-b-0 lg:border-r">
              <div class="flex h-full flex-col">
                <div>
                  <h3 class="text-2xl font-black tracking-tight text-base-content">选择练习模式</h3>
                  <p class="mt-1.5 text-sm font-medium text-base-content/50">Select Practice Mode</p>
                </div>

                <div class="mt-7 space-y-3">
                  <button
                    v-for="mode in practiceModeOptions"
                    :key="mode.value"
                    type="button"
                    class="card card-border w-full rounded-[1.1rem] bg-base-100 text-left shadow-sm transition hover:border-primary/60 hover:shadow-md"
                    :class="pendingPracticeMode === mode.value ? 'border-primary/45' : 'border-base-300/70'"
                    @click="pendingPracticeMode = mode.value"
                  >
                    <div class="card-body gap-3 px-4 py-4">
                      <div class="flex items-center gap-3">
                        <div class="avatar">
                          <div
                            class="w-14 rounded-[0.9rem]"
                            :class="pendingPracticeMode === mode.value ? 'bg-primary/12 text-primary' : 'bg-base-200 text-base-content/55'"
                          >
                            <div class="flex h-full w-full items-center justify-center">
                              <Icon :icon="mode.icon" class="text-3xl" />
                            </div>
                          </div>
                        </div>
                        <div class="min-w-0 flex-1">
                          <h4 class="truncate text-lg font-black text-base-content">{{ mode.label }}</h4>
                          <p class="mt-1 text-xs leading-5 text-base-content/58">
                            {{ mode.summary }}
                          </p>
                        </div>
                        <Icon
                          icon="solar:alt-arrow-right-linear"
                          class="text-xl"
                          :class="pendingPracticeMode === mode.value ? 'text-primary' : 'text-base-content/28'"
                        />
                      </div>
                    </div>
                  </button>
                </div>

                <div class="mt-auto rounded-[1rem] bg-primary/8 px-3.5 py-3 text-xs leading-5 text-primary">
                  {{
                    pendingCanResume
                      ? `当前难度有进度，你上次练到了第 ${pendingDifficultyProgressIndex + 1} 题，可以继续练习或重新开始。`
                      : pendingHasAnyProgress
                        ? '其他难度存在续练进度。若切换当前难度开始练习，将清空该章节所有难度的续练断点。'
                        : '当前章节还没有续练进度，确认难度后即可开始练习。'
                  }}
                </div>
              </div>
            </aside>

            <section class="relative flex min-h-[520px] flex-col overflow-hidden">
              <div class="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(247,134,49,0.22),transparent_24%),radial-gradient(circle_at_center,rgba(255,255,255,0.82),rgba(255,255,255,0.92))]"></div>
              <div class="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,248,240,0.98),rgba(255,255,255,0.92)_45%,rgba(255,241,227,0.98))]"></div>

              <div class="relative flex items-start justify-end px-5 pt-4">
                <button
                  type="button"
                  class="btn btn-ghost btn-circle btn-sm text-base-content/58 hover:bg-base-200 hover:text-base-content"
                  @click="closeStartPrompt"
                >
                  <Icon icon="mdi:close" class="text-2xl" />
                </button>
              </div>

              <div class="relative flex flex-1 flex-col px-5 pb-5 pt-1 md:px-6 lg:px-7">
                <div class="rounded-[1.1rem] border border-white/60 bg-white/72 p-5 backdrop-blur-sm">
                  <div class="flex flex-wrap items-center gap-3">
                    <span class="badge badge-primary border-0 rounded-full px-3 py-2 text-xs font-bold shadow-sm">{{ selectedPracticeModeOption.label }}</span>
                    <span class="badge badge-soft badge-secondary border-0 rounded-full px-3 py-2 text-xs">
                      {{ pendingChapter.title }}
                    </span>
                  </div>

                  <h2 class="mt-4 text-4xl font-black tracking-[-0.06em] text-base-content md:text-5xl">
                    {{ selectedPracticeModeOption.label }}
                  </h2>
                  <p class="mt-3 max-w-3xl text-base font-semibold leading-7 text-base-content/72 md:text-lg md:leading-8">
                    {{ selectedPracticeModeOption.summary }}。{{ selectedDifficultyOption.detail }}
                  </p>

                  <div class="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm md:text-base">
                    <div class="inline-flex items-center gap-3 text-base-content/55">
                      <Icon icon="solar:graph-up-linear" class="text-lg" />
                      <span class="font-semibold">选择难度</span>
                    </div>
                    <p class="font-semibold text-base-content/62">
                      <span class="font-black text-primary">{{ selectedDifficultyOption.label }}</span>
                      <span class="mx-2 text-base-content/28">·</span>
                      <span>{{ selectedDifficultyOption.caption }}</span>
                    </p>
                  </div>

                  <div class="mt-5 grid gap-3 md:grid-cols-3">
                    <button
                      v-for="item in difficultyOptions"
                      :key="item.value"
                      type="button"
                      class="card card-border rounded-[0.95rem] border-base-300 bg-base-100 text-left shadow-none transition hover:border-primary/40 hover:bg-primary/4"
                      :class="pendingDifficulty === item.value ? 'border-primary bg-primary/8 shadow-sm' : ''"
                      @click="pendingDifficulty = item.value"
                    >
                      <div class="card-body items-start gap-3 px-4 py-4">
                        <div class="flex w-full items-start justify-between gap-3">
                          <div>
                            <p class="text-2xl font-black tracking-tight text-base-content">{{ item.label }}</p>
                            <p class="mt-1.5 text-xs leading-5 text-base-content/52">{{ item.detail }}</p>
                          </div>
                          <span
                            v-if="difficultyProgressIndex(pendingChapterProgress, item.value) > 0"
                            class="inline-flex h-auto min-w-fit shrink-0 items-center whitespace-nowrap rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold leading-none text-primary-content shadow-none"
                          >
                            有进度
                          </span>
                        </div>

                        <div class="mt-auto flex w-full items-center justify-between text-base-content/45">
                          <Icon :icon="item.icon" class="text-[1.6rem]" />
                          <span class="text-xs font-semibold tracking-[0.18em] uppercase">{{ item.value }}</span>
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                <div class="mt-auto border-t border-base-300/70 pt-5">
                  <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      class="btn btn-ghost h-12 rounded-[0.95rem] px-6 text-base font-bold shadow-none"
                      @click="closeStartPrompt"
                    >
                      取消
                    </button>
                    <button
                      v-if="pendingCanResume"
                      type="button"
                      class="btn btn-outline h-12 rounded-[0.95rem] border-primary/28 px-6 text-base font-bold text-primary shadow-none hover:border-primary hover:bg-primary/8"
                      @click="goPractice(pendingChapter.id, 'restart')"
                    >
                      重新开始
                    </button>

                    <button
                      type="button"
                      class="btn btn-primary h-12 rounded-[0.95rem] px-8 text-base font-black shadow-lg shadow-primary/20"
                      @click="
                        pendingCanResume
                          ? goPractice(pendingChapter.id, 'resume')
                          : pendingHasAnyProgress
                            ? resetAndRestart(pendingChapter.id)
                            : goPractice(pendingChapter.id, 'restart')
                      "
                    >
                      {{ pendingCanResume ? '继续练习' : pendingHasAnyProgress ? '重置并重新开始' : '开始练习' }}
                      <Icon icon="solar:play-circle-bold" class="text-2xl" />
                    </button>
                  </div>
                </div>
              </div>
            </section>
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
              <div class="flex h-full min-h-[136px] items-start rounded-[12px] border border-white/40 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.62),transparent_22%),radial-gradient(circle_at_bottom_left,rgba(247,134,49,0.22),transparent_34%),linear-gradient(145deg,rgba(255,224,207,0.95),rgba(255,248,240,0.94)_45%,rgba(146,228,215,0.92))] p-4">
                <div>
                  <h2 class="max-w-[9ch] text-[1.45rem] font-black leading-[1.02] tracking-[-0.05em] text-base-content">
                    {{ course?.title || '课程详情' }}
                  </h2>
                  <p class="mt-3 text-xs text-base-content/58">No cover image available</p>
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
