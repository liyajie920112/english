<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { courseIdParamSchema } from '@english/schemas';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getCourse, getMyChapterProgress, removeLearnedCourse } from '../api/content';
import type { ChapterProgress, Course, PracticeMode } from '../api/types';
import WebShell from '../components/WebShell.vue';
import { writePracticeLaunch } from '../utils/practiceLaunch';

const route = useRoute();
const router = useRouter();
const course = ref<Course | null>(null);
const chapterProgress = ref<ChapterProgress[]>([]);
const removeConfirmVisible = ref(false);
const removing = ref(false);
const startConfirmVisible = ref(false);
const pendingStartChapterId = ref<number | null>(null);
const pendingStartMode = ref<PracticeMode>('translate');
const pendingStartCheckpoint = ref(0);
const lastPracticeModeStorageKey = 'english.practice.lastMode.v1';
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
const totalSentenceCount = computed(() =>
  orderedChapters.value.reduce((sum, chapter) => sum + (chapter.sentences?.length || 0), 0),
);
const completedSentenceCount = computed(() =>
  orderedChapters.value.reduce((sum, chapter) => {
    const total = chapter.sentences?.length || 0;
    return sum + Math.min(total, chapter.userProgress?.currentSentenceIndex || 0);
  }, 0),
);
const practiceCount = computed(() =>
  chapterProgress.value.reduce((sum, item) => sum + (item.completionCount || 0), 0),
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
const firstAvailableChapter = computed(() => recentPracticeChapter.value || orderedChapters.value[0] || null);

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

function practiceModeLabel(mode: PracticeMode) {
  if (mode === 'listening') return '学习';
  return '听写';
}

function getProgressByChapter(chapterId: number) {
  const progress = chapterProgress.value.find((item) => item.chapterId === chapterId);
  return progress || null;
}

function modeCheckpoint(progress: ChapterProgress | null | undefined, mode: PracticeMode) {
  if (!progress) return 0;
  if (mode === 'listening') return progress.listeningPracticeItemIndex || 0;
  if (mode === 'dictation') {
    return Math.max(progress.dictationPracticeItemIndex || 0, progress.dictationSegmentedPracticeItemIndex || 0);
  }
  return Math.max(progress.translatePracticeItemIndex || 0, progress.translateSegmentedPracticeItemIndex || 0);
}

function readLastPracticeMode(chapterId: number): PracticeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(lastPracticeModeStorageKey);
    const map = raw ? JSON.parse(raw) : {};
    const value = map[String(chapterId)];
    return value === 'translate' || value === 'listening' || value === 'dictation' ? value : null;
  } catch {
    return null;
  }
}

function resolveDefaultPracticeMode(chapterId: number): PracticeMode {
  const stored = readLastPracticeMode(chapterId);
  if (stored) return stored === 'dictation' ? 'translate' : stored;

  const progress = getProgressByChapter(chapterId);
  const translateCheckpoint = modeCheckpoint(progress, 'translate');
  const listeningCheckpoint = modeCheckpoint(progress, 'listening');
  if (listeningCheckpoint > translateCheckpoint) return 'listening';
  return 'translate';
}

function goPractice(chapterId: number, start: 'restart' | 'resume', mode: PracticeMode) {
  writePracticeLaunch(chapterId, {
    courseId: courseId.value,
    source: 'mine',
    start,
    mode,
  });
  router.push({
    name: 'practice',
    params: { chapterId },
  });
}

function startPractice(chapterId: number) {
  const mode = resolveDefaultPracticeMode(chapterId);
  const checkpoint = modeCheckpoint(getProgressByChapter(chapterId), mode);
  if (checkpoint > 0) {
    pendingStartChapterId.value = chapterId;
    pendingStartMode.value = mode;
    pendingStartCheckpoint.value = checkpoint;
    startConfirmVisible.value = true;
    return;
  }
  goPractice(chapterId, 'restart', mode);
}

function closeStartConfirm() {
  startConfirmVisible.value = false;
  pendingStartChapterId.value = null;
  pendingStartCheckpoint.value = 0;
}

function confirmStartPractice(start: 'restart' | 'resume') {
  if (!pendingStartChapterId.value) return;
  const chapterId = pendingStartChapterId.value;
  const mode = pendingStartMode.value;
  closeStartConfirm();
  goPractice(chapterId, start, mode);
}

function backToSource() {
  router.push({ name: 'mine' });
}

function openRemoveConfirm() {
  removeConfirmVisible.value = true;
}

function closeRemoveConfirm() {
  removeConfirmVisible.value = false;
}

async function confirmRemoveCourse() {
  if (!course.value || removing.value) return;
  removing.value = true;
  try {
    await removeLearnedCourse(course.value.id);
    router.push({ name: 'mine' });
  } finally {
    removing.value = false;
  }
}

function isRecentlyLearned(index: number) {
  return orderedChapters.value[index]?.id === recentPracticeChapterId.value;
}

function continueLearning() {
  if (!firstAvailableChapter.value) return;
  startPractice(firstAvailableChapter.value.id);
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
  <WebShell active-menu="mine">
    <div class="course-detail-page mx-auto flex w-full max-w-[1440px] flex-col gap-4">
      <button type="button" class="course-back-btn" @click="backToSource">
        <Icon icon="solar:alt-arrow-left-linear" />
        返回课程列表
      </button>

      <div v-if="startConfirmVisible" class="modal modal-open">
        <div class="modal-box max-w-lg rounded-xl border border-base-300 bg-base-100 p-5 shadow-xl">
          <h3 class="text-lg font-bold text-base-content">继续上次练习吗？</h3>
          <p class="mt-3 text-sm leading-7 text-base-content/68">
            检测到你上次使用「{{ practiceModeLabel(pendingStartMode) }}」模式练到了第 {{ pendingStartCheckpoint + 1 }} 题。
            你可以从上次位置继续，也可以从第一句重新开始。
          </p>
          <div class="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" class="btn btn-ghost rounded-lg" @click="closeStartConfirm">取消</button>
            <button type="button" class="btn btn-outline rounded-lg" @click="confirmStartPractice('restart')">重新开始</button>
            <button type="button" class="btn btn-primary rounded-lg" @click="confirmStartPractice('resume')">继续练习</button>
          </div>
        </div>
        <button type="button" class="modal-backdrop" @click="closeStartConfirm">关闭</button>
      </div>

      <section class="course-hero-panel">
        <figure class="course-hero-cover">
          <img v-if="course?.coverUrl" :src="course.coverUrl" :alt="course.title" />
          <div v-else class="course-cover-empty">No cover image available</div>
        </figure>

        <div class="course-hero-content">
          <div>
            <h1>{{ course?.title || '课程详情' }}</h1>
            <p>{{ course?.description || '按章节完成句子听写、发音回放与逐句练习，适合循序渐进地建立听写和表达能力。' }}</p>
          </div>

          <div class="course-meta-row">
            <span class="level-badge">初级</span>
            <span class="meta-item">
              <Icon icon="solar:users-group-rounded-linear" />
              {{ Math.max(1328, totalSentenceCount * 37 + 1280).toLocaleString('zh-CN') }} 人在学
            </span>
          </div>

          <div class="hero-progress-block">
            <div class="hero-progress-head">
              <span>学习进度</span>
              <strong>{{ progressPercent }}%（{{ learnedChapterCount }}/{{ chapterCount || 0 }} 节）</strong>
            </div>
            <div class="hero-progress-track">
              <div :style="{ width: `${progressPercent}%` }"></div>
            </div>
          </div>

          <div class="hero-actions">
            <button
              type="button"
              class="start-main-btn"
              :disabled="!firstAvailableChapter"
              @click="continueLearning"
            >
              <span><Icon icon="solar:play-bold" /></span>
              开始学习：{{ firstAvailableChapter?.title || '暂无章节' }}
            </button>
            <button type="button" class="remove-course-link" @click="openRemoveConfirm">
              <Icon icon="solar:trash-bin-trash-linear" />
              移除课程
            </button>
          </div>
        </div>
      </section>

      <section class="course-section-panel">
        <div class="section-title-row">
          <div class="section-title">
            <Icon icon="solar:chart-2-bold" />
            <h2>学习统计</h2>
          </div>
        </div>
        <div class="stats-grid">
          <div class="stat-item stat-blue">
            <span class="stat-icon"><Icon icon="solar:play-bold" /></span>
            <strong>{{ practiceCount }}</strong>
            <span>练习次数</span>
          </div>
          <div class="stat-item stat-green">
            <span class="stat-icon"><Icon icon="solar:book-2-linear" /></span>
            <strong>{{ completedSentenceCount }}</strong>
            <span>完成句子</span>
          </div>
          <div class="stat-item stat-red">
            <span class="stat-icon"><Icon icon="solar:close-circle-linear" /></span>
            <strong>0</strong>
            <span>错题数</span>
          </div>
          <div class="stat-item stat-yellow">
            <span class="stat-icon"><Icon icon="solar:clock-circle-linear" /></span>
            <strong>{{ formatPracticeTime(totalPracticeSeconds) }}</strong>
            <span>学习时长</span>
          </div>
        </div>
      </section>

      <section class="course-section-panel">
        <div class="section-title-row">
          <div class="section-title recent-title">
            <Icon icon="solar:history-2-bold" />
            <h2>最近练习</h2>
          </div>
          <span class="section-count">{{ recentPracticeChapter ? 1 : 0 }} 条记录</span>
        </div>

        <article v-if="recentPracticeChapter" class="recent-card" @click="startPractice(recentPracticeChapter.id)">
          <span class="recent-icon"><Icon icon="solar:headphones-round-linear" /></span>
          <div class="recent-main">
            <div class="recent-line-one">
              <strong>{{ recentPracticeChapter.title }}</strong>
              <span>听写</span>
            </div>
            <div class="recent-line-two">
              <span>{{ progressPercent }}%</span>
              <span>（{{ completedSentenceCount }}/{{ totalSentenceCount || 0 }} 句）</span>
              <Icon icon="solar:clock-circle-linear" />
              <span>{{ formatPracticeTime(recentPracticeChapter.userProgress?.totalPracticeSeconds || 0) }}</span>
            </div>
          </div>
          <time>{{ formatRecentPracticeTime(recentPracticeAt) }}</time>
        </article>

        <div v-else class="recent-empty">还没有练习记录，先从第一课开始吧。</div>
      </section>

      <section class="course-section-panel chapter-panel">
        <div class="section-title-row chapter-title-row">
          <div class="section-title">
            <Icon icon="solar:list-bold" />
            <h2>课程目录</h2>
          </div>
          <div class="chapter-summary">
            <span v-if="recentPracticeChapter">上次学到：{{ recentPracticeChapter.title }}</span>
            <span>共 {{ chapterCount }} 课节</span>
          </div>
        </div>

        <div class="chapter-list">
          <article
            v-for="(chapter, idx) in orderedChapters"
            :key="chapter.id"
            class="chapter-row"
            :class="{ active: isRecentlyLearned(idx) }"
            @click="startPractice(chapter.id)"
          >
            <span class="chapter-index">{{ String(idx + 1).padStart(2, '0') }}</span>
            <div class="chapter-content">
              <div class="chapter-head">
                <h3>{{ chapter.title }}</h3>
                <span v-if="isRecentlyLearned(idx)" class="chapter-status">最近学习</span>
                <span v-else-if="(chapter.userProgress?.completionCount || 0) > 0" class="chapter-status done">
                  已完成 {{ chapter.userProgress?.completionCount || 0 }} 次
                </span>
              </div>
              <p class="chapter-desc-two-lines">
                {{ chapter.description || '按顺序完成本章节的句子听写与发音练习。' }}
              </p>
            </div>
            <div class="chapter-side">
              <div class="chapter-meta-row">
                <span v-if="(chapter.userProgress?.totalPracticeSeconds || 0) > 0">
                  <Icon icon="solar:clock-circle-linear" />
                  {{ formatPracticeTime(chapter.userProgress?.totalPracticeSeconds || 0) }}
                </span>
                <span v-if="chapter.userProgress?.lastPracticedAt">
                  <Icon icon="solar:calendar-mark-linear" />
                  {{ formatRecentPracticeTime(chapter.userProgress?.lastPracticedAt || null) }}
                </span>
              </div>
              <button type="button" class="chapter-action" @click.stop="startPractice(chapter.id)">
                <Icon icon="solar:play-bold" />
                学习
              </button>
            </div>
          </article>
        </div>
      </section>

      <div v-if="removeConfirmVisible" class="modal modal-open">
        <div class="modal-box max-w-md rounded-xl border border-base-300 bg-base-100 p-5 shadow-xl">
          <h3 class="text-lg font-bold text-base-content">课程删除</h3>
          <p class="mt-3 text-sm leading-6 text-base-content/72">
            确定要删除课程 【{{ course?.title || '' }}】吗？此操作不可恢复。
          </p>
          <div class="mt-5 flex justify-end gap-2">
            <button type="button" class="btn btn-ghost btn-sm" :disabled="removing" @click="closeRemoveConfirm">取消</button>
            <button type="button" class="btn btn-error btn-sm text-white" :disabled="removing" @click="confirmRemoveCourse">
              {{ removing ? '删除中...' : '确认删除' }}
            </button>
          </div>
        </div>
        <button type="button" class="modal-backdrop" @click="closeRemoveConfirm">关闭</button>
      </div>
    </div>
  </WebShell>
</template>

<style scoped>
.course-detail-page {
  color: var(--color-base-content);
  padding-inline: clamp(0px, 1.1vw, 16px);
}

.course-back-btn {
  display: inline-flex;
  width: fit-content;
  align-items: center;
  gap: 10px;
  border: 0;
  background: transparent;
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  transition: color 0.16s ease, transform 0.16s ease;
}

.course-back-btn:hover {
  color: var(--color-primary);
  transform: translateX(-2px);
}

.course-hero-panel,
.course-section-panel {
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-base-100) 84%, var(--color-base-200));
  box-shadow: 0 18px 44px color-mix(in srgb, var(--color-base-content) 5%, transparent);
}

.course-hero-panel {
  display: grid;
  grid-template-columns: minmax(320px, 520px) minmax(0, 1fr);
  gap: 28px;
  padding: 28px;
}

.course-hero-cover {
  aspect-ratio: 16 / 8.65;
  overflow: hidden;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-200) 75%, var(--color-base-100));
}

.course-hero-cover img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.course-cover-empty {
  display: grid;
  height: 100%;
  place-items: center;
  color: color-mix(in srgb, var(--color-base-content) 45%, transparent);
  font-size: 13px;
}

.course-hero-content {
  display: flex;
  min-width: 0;
  flex-direction: column;
  justify-content: center;
  gap: 18px;
}

.course-hero-content h1 {
  color: var(--color-base-content);
  font-size: 25px;
  font-weight: 700;
  letter-spacing: -0.55px;
  line-height: 1.2;
}

.course-hero-content p {
  margin-top: 10px;
  max-width: 820px;
  color: color-mix(in srgb, var(--color-base-content) 56%, transparent);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.65;
}

.course-meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.level-badge {
  border-radius: 8px;
  background: color-mix(in srgb, #22c55e 12%, var(--color-base-100));
  color: #15945a;
  padding: 5px 12px;
  font-size: 13px;
  font-weight: 700;
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: color-mix(in srgb, var(--color-base-content) 52%, transparent);
  font-size: 13px;
  font-weight: 600;
}

.hero-progress-block {
  margin-top: 2px;
}

.hero-progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  font-size: 14px;
  font-weight: 700;
}

.hero-progress-head strong {
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  font-weight: 700;
}

.hero-progress-track {
  height: 8px;
  margin-top: 12px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-base-content) 7%, transparent);
}

.hero-progress-track > div {
  height: 100%;
  border-radius: inherit;
  background: var(--color-primary);
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 18px;
  margin-top: 8px;
}

.start-main-btn {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  border: 0;
  border-radius: 16px;
  background: var(--color-primary);
  color: var(--color-primary-content);
  min-height: 54px;
  padding: 0 28px;
  font-size: 15px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 12px 26px color-mix(in srgb, var(--color-primary) 22%, transparent);
}

.start-main-btn span {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
}

.remove-course-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.course-section-panel {
  padding: 28px;
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.section-title {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.section-title > svg {
  color: var(--color-primary);
  font-size: 24px;
}

.section-title h2 {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.35px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin-top: 22px;
}

.stat-item {
  display: grid;
  grid-template-columns: 54px auto;
  grid-template-rows: auto auto;
  column-gap: 16px;
  align-items: center;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-200) 62%, var(--color-base-100));
  padding: 18px;
}

.stat-icon {
  grid-row: 1 / 3;
  display: inline-flex;
  width: 54px;
  height: 54px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  font-size: 24px;
}

.stat-item strong {
  color: var(--color-base-content);
  font-size: 22px;
  font-weight: 800;
  line-height: 1;
}

.stat-item > span:last-child {
  margin-top: 5px;
  color: color-mix(in srgb, var(--color-base-content) 50%, transparent);
  font-size: 13px;
  font-weight: 700;
}

.stat-blue .stat-icon { background: color-mix(in srgb, var(--color-primary) 12%, var(--color-base-100)); color: var(--color-primary); }
.stat-green .stat-icon { background: color-mix(in srgb, #18b981 12%, var(--color-base-100)); color: #18b981; }
.stat-red .stat-icon { background: color-mix(in srgb, #ef4444 11%, var(--color-base-100)); color: #ef4444; }
.stat-yellow .stat-icon { background: color-mix(in srgb, #f59f00 13%, var(--color-base-100)); color: #f59f00; }

.recent-title > svg {
  color: #8057ee;
}

.section-count,
.chapter-summary {
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 13px;
  font-weight: 700;
}

.recent-card,
.chapter-row {
  background: color-mix(in srgb, var(--color-base-200) 58%, var(--color-base-100));
}

.recent-card {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  margin-top: 22px;
  border-radius: 12px;
  padding: 18px;
  cursor: pointer;
}

.recent-icon {
  display: inline-flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  color: var(--color-primary);
  font-size: 22px;
}

.recent-line-one,
.recent-line-two {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.recent-line-one strong {
  color: var(--color-base-content);
  font-size: 16px;
  font-weight: 800;
}

.recent-line-one span:last-child,
.recent-line-two,
.recent-card time {
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 13px;
  font-weight: 700;
}

.recent-line-two {
  margin-top: 7px;
}

.recent-line-two span:first-child {
  color: var(--color-primary);
}

.recent-empty {
  margin-top: 20px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-200) 55%, var(--color-base-100));
  padding: 22px;
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 14px;
  font-weight: 600;
}

.chapter-title-row {
  border-bottom: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
  padding-bottom: 22px;
}

.chapter-summary {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 22px;
}

.chapter-summary span:first-child {
  color: #f59f00;
}

.chapter-list {
  display: grid;
  gap: 12px;
  margin-top: 22px;
}

.chapter-row {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) auto;
  align-items: center;
  gap: 18px;
  border-radius: 12px;
  padding: 16px 18px;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

.chapter-row:hover,
.chapter-row.active {
  background: color-mix(in srgb, var(--color-primary) 7%, var(--color-base-100));
  box-shadow: inset 3px 0 0 var(--color-primary);
}

.chapter-index {
  display: inline-flex;
  width: 42px;
  height: 42px;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: var(--color-primary);
  color: var(--color-primary-content);
  font-size: 13px;
  font-weight: 800;
}

.chapter-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.chapter-head h3 {
  color: var(--color-base-content);
  font-size: 16px;
  font-weight: 800;
}

.chapter-status {
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  color: var(--color-primary);
  padding: 3px 9px;
  font-size: 12px;
  font-weight: 700;
}

.chapter-status.done {
  background: color-mix(in srgb, #18b981 11%, var(--color-base-100));
  color: #18b981;
}

.chapter-desc-two-lines {
  display: -webkit-box;
  margin-top: 6px;
  color: color-mix(in srgb, var(--color-base-content) 50%, transparent);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.55;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chapter-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  color: color-mix(in srgb, var(--color-base-content) 45%, transparent);
  font-size: 12px;
  font-weight: 700;
}

.chapter-meta-row span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.chapter-side {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 18px;
}

.chapter-action {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 0;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  color: var(--color-primary);
  height: 34px;
  padding: 0 14px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

:root[data-theme='dark'] .course-hero-panel,
:root[data-theme='dark'] .course-section-panel {
  background: color-mix(in srgb, var(--color-base-100) 78%, var(--color-base-200));
}

:root[data-theme='dark'] .recent-card,
:root[data-theme='dark'] .chapter-row,
:root[data-theme='dark'] .stat-item {
  background: color-mix(in srgb, var(--color-base-200) 62%, var(--color-base-100));
}

@media (max-width: 1024px) {
  .course-hero-panel {
    grid-template-columns: 1fr;
  }

  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .course-detail-page {
    padding-inline: 0;
  }

  .course-hero-panel,
  .course-section-panel {
    padding: 20px;
  }

  .stats-grid,
  .recent-card,
  .chapter-row {
    grid-template-columns: 1fr;
  }

  .chapter-action {
    width: fit-content;
  }
}
</style>
