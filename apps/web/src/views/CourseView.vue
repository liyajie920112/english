<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { courseIdParamSchema } from '@english/schemas';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getCourse, getMyChapterProgress, resetChapterProgress } from '../api/content';
import type { ChapterProgress, Course, PracticeMode } from '../api/types';
import PracticeModeModal from '../components/PracticeModeModal.vue';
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
const pendingPracticeMode = ref<'translate' | 'dictation' | 'listening'>('translate');
const chapterCount = computed(() => course.value?.chapters?.length || 0);
const headerBreadcrumb = computed(() => ({
  parentLabel: '我的课程包',
  parentRoute: '/mine',
  currentLabel: course.value?.title || '课程详情',
}));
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
      source: 'mine',
      start: mode,
      mode: pendingPracticeMode.value,
    },
  });
}

async function resetAndRestart(chapterId: number) {
  await resetChapterProgress(chapterId, pendingPracticeMode.value);
  if (pendingChapterProgress.value) {
    if (pendingPracticeMode.value === 'translate') pendingChapterProgress.value.translatePracticeItemIndex = 0;
    else if (pendingPracticeMode.value === 'dictation') pendingChapterProgress.value.dictationPracticeItemIndex = 0;
    else pendingChapterProgress.value.listeningPracticeItemIndex = 0;
  }
  goPractice(chapterId, 'restart');
}

function openStartPrompt(chapterId: number) {
  pendingChapterId.value = chapterId;
  pendingPracticeMode.value = 'translate';
  startPromptVisible.value = true;
}

function closeStartPrompt() {
  startPromptVisible.value = false;
  pendingChapterId.value = null;
}

function startPractice(chapterId: number) {
  openStartPrompt(chapterId);
}

async function handlePracticeModeSubmit(payload: {
  mode: PracticeMode;
  action: 'resume' | 'restart';
}) {
  if (!pendingChapter.value) return;
  pendingPracticeMode.value = payload.mode;
  if (payload.action === 'restart') {
    await resetAndRestart(pendingChapter.value.id);
    return;
  }
  goPractice(pendingChapter.value.id, 'resume');
}

function backToSource() {
  if (window.history.length > 1) {
    router.back();
    return;
  }
  router.push({ name: 'mine' });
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
    active-menu="mine"
    content-class="flex-1 min-h-0 overflow-hidden px-5 pt-4 pb-4"
    :header-breadcrumb="headerBreadcrumb"
  >
    <div class="-mx-5 flex h-full min-h-0 flex-col overflow-hidden">
      <PracticeModeModal
        :open="startPromptVisible && !!pendingChapter"
        :chapter-title="pendingChapter?.title || ''"
        :progress="pendingChapterProgress"
        :initial-mode="pendingPracticeMode"
        @close="closeStartPrompt"
        @submit="handlePracticeModeSubmit"
      />

      <div class="flex h-full w-full min-h-0 basis-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        <section class="shrink-0 h-[185px] overflow-hidden rounded-lg border border-base-300/55 bg-base-100">
          <div class="grid h-full items-stretch gap-0 bg-base-100 xl:grid-cols-[calc(185px*3/4)_minmax(0,1fr)]">
            <div class="h-full min-h-0 self-stretch border-b border-base-300/80 bg-base-100 xl:border-b-0 xl:border-r">
              <div class="flex h-full w-full items-center justify-center p-1.5">
                <div
                  class="relative h-full aspect-[3/4] overflow-hidden rounded-md"
                  :class="
                    course?.coverUrl
                      ? 'bg-base-200'
                      : 'bg-[linear-gradient(180deg,#fffaf3,#fffdf8)]'
                  "
                >
                  <img
                    v-if="course?.coverUrl"
                    :src="course.coverUrl"
                    :alt="course.title"
                    class="absolute inset-0 h-full w-full object-cover object-center"
                  />
                  <div
                    v-else
                    class="absolute inset-0 flex items-center justify-center px-2 text-center text-xs text-base-content/58"
                  >
                    No cover image available
                  </div>
                </div>
              </div>
            </div>

            <div class="h-full bg-base-100 p-3">
              <div class="flex items-start justify-between gap-4">
                <div class="min-w-0 flex-1">
                <h1 class="line-clamp-1 text-[1.3rem] font-black leading-[1.05] tracking-[-0.04em] text-base-content md:text-[1.5rem]">
                  {{ course?.title || '课程详情' }}
                </h1>
                <p class="mt-1.5 line-clamp-1 max-w-4xl text-xs leading-5 text-base-content/66 md:text-[13px]">
                  {{ course?.description || '按章节完成句子听写、发音回放与逐句练习，适合循序渐进地建立听写和表达能力。' }}
                </p>
                </div>
                <button
                  v-if="recentPracticeChapter"
                  type="button"
                  class="btn btn-ghost btn-sm h-8 min-h-0 shrink-0 rounded-md px-3 text-sm font-medium normal-case text-primary shadow-none hover:bg-primary/8"
                  @click="continueLearning"
                >
                  <Icon icon="solar:play-circle-linear" class="text-base" />
                  <span>继续学习 · {{ recentPracticeChapter.title }}</span>
                </button>
              </div>

              <div class="mt-2.5">
                <div class="h-2 w-full rounded-full bg-base-200">
                  <div
                    class="h-2 rounded-full bg-primary transition-all"
                    :style="{ width: `${progressPercent}%` }"
                  ></div>
                </div>
                <div class="mt-1.5 flex items-center justify-between text-xs font-semibold text-base-content/58">
                  <span>{{ learnedChapterCount }}/{{ chapterCount || 0 }}课程</span>
                  <span>{{ progressPercent }}%完成</span>
                </div>
                <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-base-content/66">
                  <div class="inline-flex items-center gap-2">
                    <Icon icon="solar:clock-circle-linear" class="text-base text-base-content/50" />
                    <span>练习时长</span>
                    <span class="font-semibold text-base-content/82">{{ formatPracticeTime(totalPracticeSeconds) }}</span>
                  </div>
                  <div class="inline-flex items-center gap-2">
                    <Icon icon="solar:calendar-mark-linear" class="text-base text-base-content/50" />
                    <span>最近学习</span>
                    <span class="font-semibold text-base-content/82">{{ formatRecentPracticeTime(recentPracticeAt) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="shrink-0 border-t border-base-300/80 pb-4 pt-4">
          <div class="mb-4 flex items-center justify-between">
            <h2 class="text-base font-black tracking-tight text-base-content">课程大纲</h2>
          </div>

          <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <article
              v-for="(chapter, idx) in orderedChapters"
              :key="chapter.id"
              class="cursor-pointer overflow-hidden border border-base-300/80 bg-base-100 transition duration-200 hover:border-primary/40 hover:bg-primary/5"
              @click="startPractice(chapter.id)"
            >
              <div class="flex items-start justify-between gap-3 px-4 pb-2 pt-4">
                <div class="min-w-0">
                  <h3 class="line-clamp-1 text-[1.15rem] font-black leading-snug tracking-[-0.03em] text-base-content">
                    {{ chapter.title }}
                  </h3>
                </div>
                <div class="badge badge-primary rounded-md border-0 text-xs text-primary-content shadow-none">#{{ idx + 1 }}</div>
              </div>
              <div class="px-4 pb-4 pt-1">
                <p class="chapter-desc-two-lines h-[2.5rem] text-sm leading-5 text-base-content/58">
                  {{ chapter.description || '按顺序完成本章节的句子听写与发音练习。' }}
                </p>
                <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-base-content/54">
                  <div
                    v-if="(chapter.userProgress?.totalPracticeSeconds || 0) > 0"
                    class="inline-flex items-center gap-1.5"
                  >
                    <Icon icon="solar:clock-circle-linear" class="text-sm" />
                    <span>{{ formatPracticeTime(chapter.userProgress?.totalPracticeSeconds || 0) }}</span>
                  </div>
                  <div v-if="chapter.userProgress?.lastPracticedAt" class="inline-flex items-center gap-1.5">
                    <Icon icon="solar:calendar-mark-linear" class="text-sm" />
                    <span>{{ formatRecentPracticeTime(chapter.userProgress?.lastPracticedAt || null) }}</span>
                  </div>
                </div>
                <div class="mt-3 flex flex-wrap items-center gap-2">
                  <div
                    v-if="isRecentlyLearned(idx)"
                    class="inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
                  >
                    最近学习
                  </div>
                  <div
                    v-if="(chapter.userProgress?.completionCount || 0) > 0"
                    class="inline-flex items-center gap-1.5 rounded-full bg-info/12 px-2.5 py-1 text-xs font-semibold text-info/80"
                  >
                    <Icon icon="solar:check-circle-bold" class="text-sm text-info/80" />
                    <span>已完成 {{ chapter.userProgress?.completionCount || 0 }} 次</span>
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

<style scoped>
.chapter-desc-two-lines {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
