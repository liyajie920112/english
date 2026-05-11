<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import {
  addLearnedCourse,
  getCourse,
  getCourseCategoryTree,
  getLearnedCourses,
  getMyChapterProgress,
  removeLearnedCourse,
  resetChapterProgress,
} from '../../api/content';
import type { Chapter, ChapterProgress, Course, CourseCategoryTreeNode, PracticeMode } from '../../api/types';
import PracticeModeModal from './components/PracticeModeModal.vue';
import WebShell from '../../components/WebShell.vue';
import { writePracticeLaunch } from '../../utils/practiceLaunch';

const router = useRouter();
const route = useRoute();

const course = ref<Course | null>(null);
const chapterProgress = ref<ChapterProgress[]>([]);
const learnedCourseIds = ref<Set<string>>(new Set());
const categoryTree = ref<CourseCategoryTreeNode[]>([]);
const joiningCourse = ref(false);
const removingCourse = ref(false);
const removeConfirmVisible = ref(false);
const shareCopied = ref(false);
const startPromptVisible = ref(false);
const pendingChapterPublicId = ref<string | null>(null);
const pendingPracticeMode = ref<'translate' | 'dictation' | 'listening' | 'puzzle'>('translate');

const chapterCount = computed(() => course.value?.chapters?.length || 0);
const headerBreadcrumb = computed(() => ({
  parentLabel: '课程广场',
  parentRoute: '/plaza',
  currentLabel: course.value?.title || '课程详情',
}));
const orderedChapters = computed(() =>
  [...(course.value?.chapters || [])].sort((a, b) => a.order - b.order || a.publicId.localeCompare(b.publicId)),
);
const firstChapter = computed(() => orderedChapters.value[0] || null);
const pendingChapter = computed(() => {
  if (!pendingChapterPublicId.value) return null;
  return orderedChapters.value.find((chapter) => chapter.publicId === pendingChapterPublicId.value) || null;
});
const pendingChapterProgress = computed(() => {
  if (!pendingChapterPublicId.value) return null;
  return chapterProgress.value.find((item) => item.chapterPublicId === pendingChapterPublicId.value) || null;
});

const coursePublicId = computed(() => String(route.params.coursePublicId || ''));
const isLearnedCourse = computed(() => (course.value ? learnedCourseIds.value.has(course.value.publicId) : false));
const totalSentenceCount = computed(() =>
  orderedChapters.value.reduce(
    (total, chapter) => total + (chapter.sentenceCount ?? chapter.sentences?.length ?? 0),
    0,
  ),
);
const learnerCount = computed(() => Math.max(1300, totalSentenceCount.value * 3 + chapterCount.value * 120));

const categoryPath = computed(() => {
  const categoryKey = course.value?.categoryPublicId || '';
  if (!categoryKey) return [];
  return findCategoryPath(categoryTree.value, categoryKey) || [];
});
const breadcrumbItems = computed(() => {
  const courseTitle = course.value?.title || '课程详情';
  return ['课程广场', ...categoryPath.value.map((item) => item.name), courseTitle];
});

onMounted(async () => {
  if (!coursePublicId.value) return;
  const [courseData, learnedCourses, progressData, categoryData] = await Promise.all([
    getCourse(coursePublicId.value),
    getLearnedCourses().catch(() => [] as Course[]),
    getMyChapterProgress(coursePublicId.value).catch(() => [] as ChapterProgress[]),
    getCourseCategoryTree().catch(() => [] as CourseCategoryTreeNode[]),
  ]);
  course.value = courseData;
  learnedCourseIds.value = new Set(learnedCourses.map((item) => item.publicId));
  chapterProgress.value = progressData;
  categoryTree.value = categoryData;
});

function goPractice(chapterPublicId: string, mode: 'restart' | 'resume') {
  closeStartPrompt();
  writePracticeLaunch(chapterPublicId, {
    coursePublicId: coursePublicId.value,
    source: 'plaza',
    start: mode,
    mode: pendingPracticeMode.value,
  });
  router.push({
    name: 'practice',
    params: { chapterPublicId },
  });
}

async function resetAndRestart(chapterPublicId: string) {
  await resetChapterProgress(chapterPublicId, pendingPracticeMode.value);
  if (pendingChapterProgress.value) {
    if (pendingPracticeMode.value === 'translate') pendingChapterProgress.value.translatePracticeItemIndex = 0;
    else if (pendingPracticeMode.value === 'dictation') pendingChapterProgress.value.dictationPracticeItemIndex = 0;
    else if (pendingPracticeMode.value === 'puzzle') pendingChapterProgress.value.puzzlePracticeItemIndex = 0;
    else pendingChapterProgress.value.listeningPracticeItemIndex = 0;
  }
  goPractice(chapterPublicId, 'restart');
}

function openStartPrompt(chapterPublicId: string) {
  pendingChapterPublicId.value = chapterPublicId;
  pendingPracticeMode.value = 'translate';
  startPromptVisible.value = true;
}

function closeStartPrompt() {
  startPromptVisible.value = false;
  pendingChapterPublicId.value = null;
}

function startPractice(chapterPublicId: string) {
  openStartPrompt(chapterPublicId);
}

function startFirstChapter() {
  if (!firstChapter.value) return;
  startPractice(firstChapter.value.publicId);
}

async function handlePracticeModeSubmit(payload: {
  mode: PracticeMode;
  action: 'resume' | 'restart';
}) {
  if (!pendingChapter.value) return;
  pendingPracticeMode.value = payload.mode;
  if (payload.action === 'restart') {
    await resetAndRestart(pendingChapter.value.publicId);
    return;
  }
  goPractice(pendingChapter.value.publicId, 'resume');
}

function backToPlaza() {
  if (window.history.length > 1) {
    router.back();
    return;
  }
  router.push({ name: 'plaza' });
}

function chapterSentenceCount(chapter: Chapter) {
  return chapter.sentenceCount ?? chapter.sentences?.length ?? 0;
}

function findCategoryPath(
  nodes: CourseCategoryTreeNode[],
  key: string,
  stack: CourseCategoryTreeNode[] = [],
): CourseCategoryTreeNode[] | null {
  for (const node of nodes) {
    const nextStack = [...stack, node];
    if (node.publicId === key) return nextStack;
    const childPath = findCategoryPath(node.children || [], key, nextStack);
    if (childPath) return childPath;
  }
  return null;
}

async function joinCurrentCourse() {
  if (!course.value || isLearnedCourse.value || joiningCourse.value) return;
  joiningCourse.value = true;
  try {
    await addLearnedCourse(course.value.publicId);
    learnedCourseIds.value = new Set([...learnedCourseIds.value, course.value.publicId]);
  } finally {
    joiningCourse.value = false;
  }
}

async function removeCurrentCourse() {
  if (!course.value || !isLearnedCourse.value || removingCourse.value) return;
  removingCourse.value = true;
  try {
    await removeLearnedCourse(course.value.publicId);
    const nextIds = new Set(learnedCourseIds.value);
    nextIds.delete(course.value.publicId);
    learnedCourseIds.value = nextIds;
    removeConfirmVisible.value = false;
  } finally {
    removingCourse.value = false;
  }
}

function openRemoveConfirm() {
  removeConfirmVisible.value = true;
}

function closeRemoveConfirm() {
  if (removingCourse.value) return;
  removeConfirmVisible.value = false;
}

async function shareCurrentCourse() {
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  if (!shareUrl) return;
  if (navigator.share) {
    try {
      await navigator.share({ title: course.value?.title || '课程详情', url: shareUrl });
      return;
    } catch {
      // ignore share cancel
    }
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(shareUrl);
    shareCopied.value = true;
    window.setTimeout(() => {
      shareCopied.value = false;
    }, 1600);
  }
}

function onPrimaryAction() {
  if (!isLearnedCourse.value) {
    void joinCurrentCourse();
    return;
  }
  startFirstChapter();
}
</script>

<template>
  <WebShell
    active-menu="market"
    :header-breadcrumb="headerBreadcrumb"
  >
    <div class="mx-auto flex min-h-full w-full max-w-[1440px] flex-col">
      <PracticeModeModal
        :open="startPromptVisible && !!pendingChapter"
        :chapter-title="pendingChapter?.title || ''"
        :progress="pendingChapterProgress"
        :initial-mode="pendingPracticeMode"
        @close="closeStartPrompt"
        @submit="handlePracticeModeSubmit"
      />

      <div class="plaza-course-detail flex w-full flex-1 flex-col gap-4 px-5 py-4">
        <nav class="plaza-detail-breadcrumb" aria-label="课程路径">
          <button type="button" class="plaza-breadcrumb-back" @click="backToPlaza">
            <Icon icon="solar:alt-arrow-left-linear" />
          </button>
          <template v-for="(item, idx) in breadcrumbItems" :key="`${item}-${idx}`">
            <span v-if="idx > 0" class="plaza-breadcrumb-sep">›</span>
            <span :class="idx === breadcrumbItems.length - 1 ? 'plaza-breadcrumb-current' : 'plaza-breadcrumb-item'">
              {{ item }}
            </span>
          </template>
        </nav>

        <section class="plaza-course-hero">
          <div class="plaza-course-cover-wrap">
            <div class="plaza-course-cover">
              <img
                v-if="course?.coverUrl"
                :src="course.coverUrl"
                :alt="course.title"
                class="absolute inset-0 h-full w-full object-cover"
              />
              <div v-else class="plaza-cover-empty">暂无封面</div>
            </div>
          </div>

          <div class="plaza-course-main">
            <div class="plaza-course-title-row">
              <h1 class="plaza-course-title">{{ course?.title || '课程详情' }}</h1>
              <span v-if="isLearnedCourse" class="plaza-learned-badge">
                <Icon icon="solar:check-circle-linear" />
                已加入学习
              </span>
            </div>

            <div class="plaza-course-meta">
              <span class="plaza-meta-item">
                <Icon icon="solar:users-group-rounded-linear" />
                {{ learnerCount }} 人在学
              </span>
              <span class="plaza-meta-item">
                <Icon icon="solar:book-2-linear" />
                {{ chapterCount }} 课节
              </span>
              <span class="plaza-meta-item">
                <Icon icon="solar:document-text-linear" />
                {{ totalSentenceCount }} 句子
              </span>
            </div>

            <p class="plaza-course-desc">
              {{ course?.description || '课程内容按章节渐进组织，建议从第一课开始学习，逐步完成听写、朗读和表达训练。' }}
            </p>

            <div class="plaza-course-actions">
              <button
                type="button"
                class="btn btn-primary h-11 min-h-0 rounded-xl px-5 text-[15px] font-semibold normal-case"
                :disabled="!firstChapter || joiningCourse"
                @click="onPrimaryAction"
              >
                <Icon :icon="isLearnedCourse ? 'solar:play-circle-linear' : 'solar:add-circle-linear'" class="text-lg" />
                <span>{{ isLearnedCourse ? '开始学习' : '加入我的课程库' }}</span>
              </button>
              <button
                v-if="isLearnedCourse"
                type="button"
                class="plaza-remove-btn"
                :disabled="removingCourse"
                @click="openRemoveConfirm"
              >
                <Icon icon="solar:trash-bin-minimalistic-linear" class="text-lg" />
                <span>移除</span>
              </button>
              <button
                type="button"
                class="btn h-11 min-h-0 rounded-xl border border-base-300 bg-base-100 px-5 text-[15px] font-semibold normal-case text-base-content/78 shadow-none hover:bg-base-200"
                @click="shareCurrentCourse"
              >
                <Icon icon="solar:share-linear" class="text-lg" />
                <span>{{ shareCopied ? '已复制链接' : '分享' }}</span>
              </button>
            </div>
          </div>
        </section>

        <section class="plaza-chapter-panel">
          <div class="plaza-chapter-head">
            <h2>
              <Icon icon="solar:list-linear" />
              <span>课程目录</span>
            </h2>
            <span class="plaza-chapter-summary">共 {{ chapterCount }} 课节 · {{ totalSentenceCount }} 句子</span>
          </div>

          <div class="plaza-chapter-list">
            <article
              v-for="(chapter, idx) in orderedChapters"
              :key="chapter.publicId"
              class="plaza-chapter-item"
            >
              <div class="plaza-chapter-index">{{ String(idx + 1).padStart(2, '0') }}</div>
              <div class="plaza-chapter-content">
                <h3>{{ chapter.title }}</h3>
                <p class="chapter-desc-two-lines">
                  {{ chapter.description || '按顺序完成本章节的句子练习，强化核心词汇与表达。' }}
                </p>
              </div>
              <div class="plaza-chapter-right">
                <span>{{ chapterSentenceCount(chapter) }} 句</span>
              </div>
            </article>
          </div>
        </section>
      </div>

      <div v-if="removeConfirmVisible" class="modal modal-open">
        <div class="modal-box max-w-md rounded-xl border border-base-300 bg-base-100 p-5 shadow-xl">
          <h3 class="text-lg font-bold text-base-content">课程删除</h3>
          <p class="mt-3 text-sm leading-6 text-base-content/72">
            确定要从我的课程库中移除课程【{{ course?.title || '' }}】吗？移除后不会删除课程内容。
          </p>
          <div class="mt-5 flex justify-end gap-2">
            <button type="button" class="btn btn-ghost btn-sm" :disabled="removingCourse" @click="closeRemoveConfirm">取消</button>
            <button type="button" class="btn btn-error btn-sm text-white" :disabled="removingCourse" @click="removeCurrentCourse">
              {{ removingCourse ? '移除中...' : '确认移除' }}
            </button>
          </div>
        </div>
        <button type="button" class="modal-backdrop" :disabled="removingCourse" @click="closeRemoveConfirm">关闭</button>
      </div>
    </div>
  </WebShell>
</template>

<style scoped>
.plaza-course-detail {
  background: transparent;
}

.plaza-detail-breadcrumb {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  color: #5f6f89;
  font-size: 14px;
  font-weight: 500;
}

.plaza-breadcrumb-back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  background: transparent;
  border-radius: 8px;
  color: #60728f;
  cursor: pointer;
}

.plaza-breadcrumb-back:hover {
  background: #e2e8f7;
}

.plaza-breadcrumb-item {
  white-space: nowrap;
}

.plaza-breadcrumb-current {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #2b3445;
  font-weight: 600;
}

.plaza-breadcrumb-sep {
  color: #8b99b1;
}

.plaza-course-hero {
  display: grid;
  grid-template-columns: minmax(260px, 470px) minmax(0, 1fr);
  gap: 20px;
  border-radius: 18px;
  border: 0;
  background: #ffffff;
  box-shadow:
    0 10px 24px rgba(28, 43, 79, 0.08),
    0 2px 8px rgba(28, 43, 79, 0.04);
  padding: 20px;
}

.plaza-course-cover-wrap {
  display: flex;
}

.plaza-course-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 14px;
  overflow: hidden;
  background: linear-gradient(135deg, #f1f5ff, #e8eefc);
}

.plaza-cover-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #7b88a0;
  font-size: 14px;
}

.plaza-course-main {
  min-width: 0;
}

.plaza-course-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.plaza-course-title {
  margin: 0;
  color: #1f2a3d;
  font-size: 22px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.02em;
}

.plaza-learned-badge {
  display: inline-flex;
  min-height: 28px;
  align-items: center;
  gap: 6px;
  border: 1px solid rgba(31, 167, 116, 0.18);
  border-radius: 999px;
  background: #edf9f3;
  color: #20845f;
  padding: 4px 10px;
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}

.plaza-learned-badge :deep(svg) {
  font-size: 16px;
}

.plaza-course-meta {
  margin-top: 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 18px;
  border-radius: 12px;
  background: #f4f7fd;
  padding: 10px 14px;
}

.plaza-meta-split {
  width: 1px;
  height: 20px;
  background: #d7dfed;
}

.plaza-meta-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #33435d;
  font-size: 14px;
  font-weight: 600;
}

.plaza-meta-item :deep(svg) {
  font-size: 17px;
  color: #5672a8;
}

.plaza-course-desc {
  margin: 14px 0 0;
  color: #4f5f79;
  font-size: 15px;
  line-height: 1.75;
}

.plaza-course-actions {
  margin-top: 18px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.plaza-remove-btn {
  display: inline-flex;
  min-height: 0;
  height: 38px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid rgba(220, 62, 62, 0.18);
  border-radius: 10px;
  background: rgba(255, 237, 237, 0.92);
  color: #c94b4b;
  padding: 0 14px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
  transition:
    background-color 0.18s ease,
    border-color 0.18s ease,
    color 0.18s ease;
}

.plaza-remove-btn:hover:not(:disabled) {
  border-color: rgba(210, 52, 52, 0.26);
  background: #ffe3e3;
  color: #b93636;
}

.plaza-remove-btn:disabled {
  cursor: not-allowed;
  opacity: 0.58;
}

.plaza-remove-btn :deep(svg) {
  font-size: 16px;
}

.plaza-chapter-panel {
  border-radius: 18px;
  border: 0;
  background: #ffffff;
  box-shadow:
    0 10px 24px rgba(28, 43, 79, 0.08),
    0 2px 8px rgba(28, 43, 79, 0.04);
  padding: 16px;
}

.plaza-chapter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid #e5eaf5;
}

.plaza-chapter-head h2 {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #1f2a3d;
  font-size: 18px;
  font-weight: 700;
}

.plaza-chapter-head h2 :deep(svg) {
  color: #3a66c9;
  font-size: 24px;
}

.plaza-chapter-summary {
  display: inline-flex;
  align-items: center;
  height: 32px;
  border-radius: 999px;
  background: #f2f5fb;
  color: #5f708c;
  padding: 0 14px;
  font-size: 14px;
  font-weight: 500;
}

.plaza-chapter-list {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.plaza-chapter-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  border-radius: 12px;
  background: #f7f9fe;
  padding: 14px 16px;
  cursor: default;
}

.plaza-chapter-index {
  min-width: 42px;
  height: 42px;
  border-radius: 10px;
  background: #2f63dd;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.plaza-chapter-content h3 {
  margin: 0;
  color: #1f2a3d;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.25;
}

.plaza-chapter-content p {
  margin: 8px 0 0;
  color: #60718d;
  font-size: 14px;
  line-height: 1.65;
}

.plaza-chapter-right {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: #5c6f8f;
  font-size: 15px;
  white-space: nowrap;
}

.chapter-desc-two-lines {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
}

:global(:root[data-theme='dark'] .plaza-detail-breadcrumb) {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

:global(:root[data-theme='dark'] .plaza-breadcrumb-back) {
  color: color-mix(in srgb, var(--color-base-content) 68%, transparent);
}

:global(:root[data-theme='dark'] .plaza-breadcrumb-back:hover) {
  background: var(--color-base-300);
}

:global(:root[data-theme='dark'] .plaza-breadcrumb-current) {
  color: var(--color-base-content);
}

:global(:root[data-theme='dark'] .plaza-breadcrumb-sep) {
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
}

:global(:root[data-theme='dark'] .plaza-course-hero) {
  background: var(--color-base-100);
  box-shadow:
    rgba(0, 0, 0, 0.3) 0px 10px 24px,
    rgba(0, 0, 0, 0.2) 0px 3px 8px;
}

:global(:root[data-theme='dark'] .plaza-course-cover) {
  background: linear-gradient(135deg, var(--color-base-300), var(--color-base-200));
}

:global(:root[data-theme='dark'] .plaza-cover-empty) {
  color: color-mix(in srgb, var(--color-base-content) 52%, transparent);
}

:global(:root[data-theme='dark'] .plaza-course-title) {
  color: var(--color-base-content);
}

:global(:root[data-theme='dark'] .plaza-learned-badge) {
  border-color: color-mix(in srgb, #52d89a 26%, transparent);
  background: color-mix(in srgb, #37c785 14%, var(--color-base-200));
  color: #7ee0b0;
}

:global(:root[data-theme='dark'] .plaza-course-meta) {
  background: var(--color-base-200);
}

:global(:root[data-theme='dark'] .plaza-meta-split) {
  background: color-mix(in srgb, var(--color-base-content) 14%, transparent);
}

:global(:root[data-theme='dark'] .plaza-meta-item) {
  color: color-mix(in srgb, var(--color-base-content) 78%, transparent);
}

:global(:root[data-theme='dark'] .plaza-meta-item svg) {
  color: var(--color-primary);
}

:global(:root[data-theme='dark'] .plaza-course-desc) {
  color: color-mix(in srgb, var(--color-base-content) 66%, transparent);
}

:global(:root[data-theme='dark'] .plaza-course-actions .btn:not(.btn-primary)) {
  border-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  background: var(--color-base-200);
  color: color-mix(in srgb, var(--color-base-content) 82%, transparent);
}

:global(:root[data-theme='dark'] .plaza-course-actions .btn:not(.btn-primary):hover) {
  background: var(--color-base-300);
}

:global(:root[data-theme='dark'] .plaza-remove-btn) {
  border-color: color-mix(in srgb, #ff8f8f 26%, transparent);
  background: color-mix(in srgb, #ff6f6f 14%, var(--color-base-200));
  color: #ffb0b0;
}

:global(:root[data-theme='dark'] .plaza-remove-btn:hover:not(:disabled)) {
  border-color: color-mix(in srgb, #ff9b9b 36%, transparent);
  background: color-mix(in srgb, #ff6f6f 20%, var(--color-base-300));
  color: #ffc2c2;
}

:global(:root[data-theme='dark'] .plaza-chapter-panel) {
  background: var(--color-base-100);
  box-shadow:
    rgba(0, 0, 0, 0.3) 0px 10px 24px,
    rgba(0, 0, 0, 0.2) 0px 3px 8px;
}

:global(:root[data-theme='dark'] .plaza-chapter-head) {
  border-bottom-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
}

:global(:root[data-theme='dark'] .plaza-chapter-head h2) {
  color: var(--color-base-content);
}

:global(:root[data-theme='dark'] .plaza-chapter-head h2 svg) {
  color: var(--color-primary);
}

:global(:root[data-theme='dark'] .plaza-chapter-summary) {
  background: var(--color-base-200);
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
}

:global(:root[data-theme='dark'] .plaza-chapter-item) {
  background: var(--color-base-200);
}

:global(:root[data-theme='dark'] .plaza-chapter-item:hover) {
  background: var(--color-base-300);
}

:global(:root[data-theme='dark'] .plaza-chapter-content h3) {
  color: var(--color-base-content);
}

:global(:root[data-theme='dark'] .plaza-chapter-content p) {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

:global(:root[data-theme='dark'] .plaza-chapter-right) {
  color: color-mix(in srgb, var(--color-base-content) 68%, transparent);
}

@media (max-width: 1280px) {
  .plaza-course-title {
    font-size: 20px;
  }

  .plaza-course-desc {
    font-size: 14px;
  }

  .plaza-chapter-head h2 {
    font-size: 17px;
  }

  .plaza-chapter-content h3 {
    font-size: 15px;
  }
}

@media (max-width: 1024px) {
  .plaza-course-hero {
    grid-template-columns: 1fr;
  }

  .plaza-course-cover-wrap {
    max-width: 520px;
  }

  .plaza-chapter-item {
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-areas:
      'index content'
      'index meta';
  }

  .plaza-chapter-content {
    grid-area: content;
  }

  .plaza-chapter-right {
    grid-area: meta;
    padding-left: 2px;
  }
}
</style>
