<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { courseIdParamSchema } from '@english/schemas';
import { computed, onMounted, ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { getCourse, getLearnedCourses, getMyChapterProgress, resetChapterProgress } from '../api/content';
import type { ChapterProgress, Course, PracticeMode } from '../api/types';
import PracticeModeModal from '../components/PracticeModeModal.vue';
import WebShell from '../components/WebShell.vue';

const router = useRouter();
const route = useRoute();

const course = ref<Course | null>(null);
const chapterProgress = ref<ChapterProgress[]>([]);
const learnedCourseIds = ref<Set<number>>(new Set());
const startPromptVisible = ref(false);
const pendingChapterId = ref<number | null>(null);
const pendingPracticeMode = ref<'translate' | 'dictation' | 'listening'>('translate');

const chapterCount = computed(() => course.value?.chapters?.length || 0);
const headerBreadcrumb = computed(() => ({
  parentLabel: '课程广场',
  parentRoute: '/plaza',
  currentLabel: course.value?.title || '课程详情',
}));
const orderedChapters = computed(() =>
  [...(course.value?.chapters || [])].sort((a, b) => a.order - b.order || a.id - b.id),
);
const firstChapter = computed(() => orderedChapters.value[0] || null);
const pendingChapter = computed(() => {
  if (!pendingChapterId.value) return null;
  return orderedChapters.value.find((chapter) => chapter.id === pendingChapterId.value) || null;
});
const pendingChapterProgress = computed(() => {
  if (!pendingChapterId.value) return null;
  return chapterProgress.value.find((item) => item.chapterId === pendingChapterId.value) || null;
});

const courseId = computed(() => {
  const parsed = courseIdParamSchema.safeParse({ courseId: route.params.courseId });
  return parsed.success ? parsed.data.courseId : 0;
});
const isLearnedCourse = computed(() => (course.value ? learnedCourseIds.value.has(course.value.id) : false));

onMounted(async () => {
  if (!courseId.value) return;
  const [courseData, learnedCourses, progressData] = await Promise.all([
    getCourse(courseId.value),
    getLearnedCourses().catch(() => [] as Course[]),
    getMyChapterProgress(courseId.value).catch(() => [] as ChapterProgress[]),
  ]);
  course.value = courseData;
  learnedCourseIds.value = new Set(learnedCourses.map((item) => item.id));
  chapterProgress.value = progressData;
});

function goPractice(chapterId: number, mode: 'restart' | 'resume') {
  closeStartPrompt();
  router.push({
    name: 'practice',
    params: { chapterId },
    query: {
      courseId: String(courseId.value),
      source: 'plaza',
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

function startFirstChapter() {
  if (!firstChapter.value) return;
  startPractice(firstChapter.value.id);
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

function backToPlaza() {
  if (window.history.length > 1) {
    router.back();
    return;
  }
  router.push({ name: 'plaza' });
}
</script>

<template>
  <WebShell
    active-menu="market"
    content-class="flex-1 overflow-x-hidden px-5 pt-4 pb-4"
    :header-breadcrumb="headerBreadcrumb"
  >
    <div class="-mx-5 flex min-h-full flex-col">
      <PracticeModeModal
        :open="startPromptVisible && !!pendingChapter"
        :chapter-title="pendingChapter?.title || ''"
        :progress="pendingChapterProgress"
        :initial-mode="pendingPracticeMode"
        @close="closeStartPrompt"
        @submit="handlePracticeModeSubmit"
      />

      <div class="flex w-full flex-1 flex-col gap-3 px-5 py-4">
        <section class="h-[192px] overflow-hidden rounded-lg border border-base-300/55 bg-base-100">
          <div class="grid h-full gap-0 bg-base-100 xl:grid-cols-[min-content_minmax(0,1fr)]">
            <div class="h-full border-b border-base-300/80 bg-base-100 p-3.5 xl:border-b-0">
              <div class="flex h-full items-center justify-center">
              <div
                class="relative h-full max-w-full aspect-[3/4] overflow-hidden rounded-lg p-4"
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
                  class="absolute inset-0 h-full w-full object-cover"
                />
                <div v-if="course?.coverUrl" class="absolute inset-0 bg-gradient-to-t from-black/40 via-black/10 to-transparent"></div>
                <div v-if="!course?.coverUrl" class="relative z-10">
                  <p class="mt-3 text-xs text-base-content/58">No cover image available</p>
                </div>
              </div>
              </div>
            </div>

            <div class="flex h-full flex-col justify-between bg-base-100 p-3.5">
              <div>
              <h1 class="text-[1.35rem] font-black leading-[1.06] tracking-[-0.04em] text-base-content md:text-[1.6rem]">
                {{ course?.title || '课程详情' }}
              </h1>
              <p class="mt-2.5 max-w-4xl text-sm leading-6 text-base-content/66 md:text-[14px]">
                {{ course?.description || '按章节了解内容并开始练习。' }}
              </p>
              <div class="mt-4 inline-flex items-center gap-2 rounded-full bg-base-200/65 px-3 py-1.5 text-xs font-semibold text-base-content/72">
                <Icon icon="solar:document-text-linear" class="text-sm" />
                <span>{{ chapterCount }} 个章节可学习</span>
              </div>
              </div>
              <div class="mt-3 flex items-center justify-end gap-2">
                <div
                  v-if="isLearnedCourse"
                  class="inline-flex items-center gap-1 rounded-md bg-base-200/70 px-2 py-1 text-xs font-medium text-base-content/58"
                >
                  <Icon icon="solar:check-circle-linear" class="text-[13px] text-base-content/45" />
                  <span>已获得</span>
                </div>
                <button
                  type="button"
                  class="btn btn-primary btn-sm h-9 min-h-0 rounded-md px-4 text-sm font-semibold normal-case"
                  :disabled="!firstChapter"
                  @click="startFirstChapter"
                >
                  开始学习
                </button>
              </div>
            </div>
          </div>
        </section>

        <section class="border-t border-base-300/80 pb-4 pt-4">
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
