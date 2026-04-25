<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getCourseCategoryTree, getLearnedCourses, removeLearnedCourse } from '../api/content';
import type { Chapter, Course, CourseCategoryTreeNode } from '../api/types';
import WebShell from '../components/WebShell.vue';

defineOptions({ name: 'MineView' });

const router = useRouter();
const courses = ref<Course[]>([]);
const categoryTree = ref<CourseCategoryTreeNode[]>([]);
const loading = ref(true);
const keyword = ref('');
const activeCategoryId = ref<number | null>(null);
const activeLevel = ref('all');
const activeSort = ref<'joined' | 'recent' | 'progress'>('joined');
const removeConfirmVisible = ref(false);
const removeTargetCourse = ref<Course | null>(null);
const removing = ref(false);

const levelOptions = [
  { key: 'all', label: '全部' },
  { key: 'beginner', label: '初级' },
  { key: 'intermediate', label: '中级' },
  { key: 'advanced', label: '高级' },
];

const sortOptions = [
  { key: 'joined' as const, label: '加入时间' },
  { key: 'recent' as const, label: '最近练习' },
  { key: 'progress' as const, label: '练习进度' },
];

const coverThemes = [
  'from-[#fff6dc] via-[#f8f3e8] to-[#e7f0ff]',
  'from-[#eef7ff] via-[#f7fbff] to-[#e8edf9]',
  'from-[#fff4ec] via-[#f8f3ef] to-[#edf5ff]',
  'from-[#f4f7ff] via-[#f6f5f4] to-[#e7eef8]',
];

onMounted(loadLearnedCourses);

async function loadLearnedCourses() {
  loading.value = true;
  try {
    const [courseData, categoryData] = await Promise.all([getLearnedCourses(), getCourseCategoryTree().catch(() => [])]);
    courses.value = courseData;
    categoryTree.value = categoryData;
  } finally {
    loading.value = false;
  }
}

function openRemoveConfirm(course: Course) {
  removeTargetCourse.value = course;
  removeConfirmVisible.value = true;
}

function closeRemoveConfirm() {
  removeConfirmVisible.value = false;
  removeTargetCourse.value = null;
}

async function confirmRemoveCourse() {
  if (!removeTargetCourse.value || removing.value) return;
  removing.value = true;
  try {
    const courseId = removeTargetCourse.value.id;
    await removeLearnedCourse(courseId);
    courses.value = courses.value.filter((course) => course.id !== courseId);
    closeRemoveConfirm();
  } finally {
    removing.value = false;
  }
}

function openCourse(courseId: number) {
  router.push({ name: 'course-mine', params: { courseId } });
}

function goPlaza() {
  router.push({ name: 'plaza' });
}

function getTheme(index: number) {
  return coverThemes[index % coverThemes.length];
}

function getChapters(course: Course) {
  return course.chapters || [];
}

function getCompletedChapterCount(course: Course) {
  return getChapters(course).filter((chapter) => (chapter.userProgress?.completionCount || 0) > 0).length;
}

function getCourseProgressPercent(course: Course) {
  const total = getChapters(course).length;
  if (!total) return 0;
  return Math.max(0, Math.round((getCompletedChapterCount(course) / total) * 100));
}

function getLastPracticedAt(course: Course) {
  return getChapters(course)
    .map((chapter) => chapter.userProgress?.lastPracticedAt)
    .filter(Boolean)
    .sort((a, b) => new Date(b || '').getTime() - new Date(a || '').getTime())[0];
}

function formatRelativeTime(value?: string | null) {
  if (!value) return '还未开始';
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60000));
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  return `${days}天前`;
}

function formatDuration(seconds: number) {
  if (!seconds) return '0秒';
  const minutes = Math.floor(seconds / 60);
  const restSeconds = seconds % 60;
  if (!minutes) return `${restSeconds}秒`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  if (!hours) return restSeconds ? `${minutes}分${restSeconds}秒` : `${minutes}分钟`;
  return restMinutes ? `${hours}小时${restMinutes}分钟` : `${hours}小时`;
}

function collectCategoryIds(node: CourseCategoryTreeNode): number[] {
  return [node.id, ...node.children.flatMap((child) => collectCategoryIds(child))];
}

function getContinueChapter(course: Course): Chapter | undefined {
  const chapters = getChapters(course);
  return chapters.find((chapter) => (chapter.userProgress?.completionCount || 0) === 0) || chapters[0];
}

function getChapterSentenceProgress(chapter?: Chapter) {
  if (!chapter) return { practiced: 0, total: 0 };
  const total = chapter.sentences?.length || 0;
  const practiced = Math.min(total, chapter.userProgress?.currentSentenceIndex || 0);
  return { practiced, total };
}

const totalChapterCount = computed(() => courses.value.reduce((sum, course) => sum + getChapters(course).length, 0));
const completedChapterTotal = computed(() => courses.value.reduce((sum, course) => sum + getCompletedChapterCount(course), 0));
const learningCourseCount = computed(() => courses.value.filter((course) => getCourseProgressPercent(course) > 0 && getCourseProgressPercent(course) < 100).length);
const todayPracticeCourseCount = computed(() => {
  const today = new Date().toDateString();
  return courses.value.filter((course) => getChapters(course).some((chapter) => chapter.userProgress?.lastPracticedAt && new Date(chapter.userProgress.lastPracticedAt).toDateString() === today)).length;
});
const todayPracticeSeconds = computed(() => {
  const today = new Date().toDateString();
  return courses.value.reduce((sum, course) => {
    return sum + getChapters(course).reduce((chapterSum, chapter) => {
      const progress = chapter.userProgress;
      if (!progress?.lastPracticedAt || new Date(progress.lastPracticedAt).toDateString() !== today) return chapterSum;
      return chapterSum + (progress.totalPracticeSeconds || 0);
    }, 0);
  }, 0);
});

const stats = computed(() => [
  { label: '加入课程', value: courses.value.length, tone: 'ink' },
  { label: '总课节数', value: totalChapterCount.value, tone: 'ink' },
  { label: '已完成课节', value: completedChapterTotal.value, tone: 'green' },
  { label: '学习中课程', value: learningCourseCount.value, tone: 'blue' },
  { label: '今日练习课程', value: todayPracticeCourseCount.value, tone: 'purple' },
  { label: '今日时长', value: formatDuration(todayPracticeSeconds.value), tone: 'orange' },
]);

const categoryOptions = computed(() => [
  { id: null as number | null, label: '全部' },
  ...categoryTree.value.map((category) => ({ id: category.id, label: category.name })),
]);

const activeCategoryIds = computed(() => {
  if (activeCategoryId.value == null) return null;
  const match = categoryTree.value.find((category) => category.id === activeCategoryId.value);
  return match ? collectCategoryIds(match) : [activeCategoryId.value];
});

const filteredCourses = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  const list = courses.value.filter((course) => {
    const matchesKeyword = !q || `${course.title} ${course.description || ''}`.toLowerCase().includes(q);
    const matchesCategory = !activeCategoryIds.value || (course.categoryId != null && activeCategoryIds.value.includes(course.categoryId));
    return matchesKeyword && matchesCategory;
  });

  return [...list].sort((a, b) => {
    if (activeSort.value === 'progress') return getCourseProgressPercent(b) - getCourseProgressPercent(a);
    if (activeSort.value === 'recent') {
      return new Date(getLastPracticedAt(b) || 0).getTime() - new Date(getLastPracticedAt(a) || 0).getTime();
    }
    return b.id - a.id;
  });
});

const continueCourse = computed(() => {
  return [...courses.value]
    .sort((a, b) => new Date(getLastPracticedAt(b) || 0).getTime() - new Date(getLastPracticedAt(a) || 0).getTime())[0];
});

const continueChapter = computed(() => (continueCourse.value ? getContinueChapter(continueCourse.value) : undefined));
const continueProgress = computed(() => getChapterSentenceProgress(continueChapter.value));
</script>

<template>
  <WebShell active-menu="mine">
    <div class="mine-page mx-auto flex flex-col gap-4">
      <section class="mine-dashboard">
        <div class="mine-toolbar">
          <h1 class="mine-title">我的课程</h1>
          <label class="mine-search">
            <Icon icon="solar:magnifer-linear" class="text-[22px]" />
            <input v-model="keyword" type="search" placeholder="搜索课程名称..." />
          </label>
          <button type="button" class="mine-add-btn" @click="goPlaza">
            <Icon icon="solar:add-circle-linear" class="text-[19px]" />
            添加课程
          </button>
        </div>

        <div class="mine-stats-grid">
          <div v-for="item in stats" :key="item.label" class="mine-stat-card" :data-tone="item.tone">
            <span>{{ item.label }}</span>
            <strong>{{ item.value }}</strong>
          </div>
        </div>

        <div class="mine-filters">
          <div class="filter-row">
            <div class="filter-label">
              <Icon icon="solar:folder-open-linear" />
              类别
            </div>
            <div class="segmented-control">
              <button
                v-for="item in categoryOptions"
                :key="item.id ?? 'all'"
                type="button"
                :class="{ active: activeCategoryId === item.id }"
                @click="activeCategoryId = item.id"
              >
                {{ item.label }}
              </button>
            </div>
          </div>

          <div class="filter-row">
            <div class="filter-label">
              <Icon icon="solar:chart-2-linear" />
              等级
            </div>
            <div class="segmented-control compact">
              <button
                v-for="item in levelOptions"
                :key="item.key"
                type="button"
                :class="{ active: activeLevel === item.key }"
                @click="activeLevel = item.key"
              >
                {{ item.label }}
              </button>
            </div>
          </div>

          <div class="filter-row filter-row-full">
            <div class="filter-label">
              <Icon icon="solar:sort-vertical-linear" />
              排序
            </div>
            <div class="segmented-control compact">
              <button
                v-for="item in sortOptions"
                :key="item.key"
                type="button"
                :class="{ active: activeSort === item.key }"
                @click="activeSort = item.key"
              >
                {{ item.label }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <Transition name="view-fade" mode="out-in">
        <div v-if="loading" key="loading" class="mine-loading-panel">
          <span class="loading loading-dots loading-lg text-primary"></span>
          <span>正在整理你的课程...</span>
        </div>

        <div v-else-if="courses.length" key="content" class="flex flex-col gap-4">
          <section v-if="continueCourse" class="continue-panel">
            <div class="continue-head">
              <div class="continue-title">
                <span class="continue-icon"><Icon icon="solar:play-bold" /></span>
                <h2>继续学习</h2>
              </div>
              <div class="continue-actions">
                <span>{{ formatRelativeTime(getLastPracticedAt(continueCourse)) }}</span>
                <button type="button" @click="openCourse(continueCourse.id)">
                  <Icon icon="solar:alt-arrow-right-linear" />
                  查看课程
                </button>
              </div>
            </div>

            <article class="continue-card" @click="openCourse(continueCourse.id)">
              <figure class="continue-cover bg-gradient-to-br" :class="getTheme(0)">
                <img v-if="continueCourse.coverUrl" :src="continueCourse.coverUrl" :alt="continueCourse.title" />
                <Icon v-else icon="solar:book-2-bold-duotone" />
              </figure>
              <div class="continue-info">
                <h3>{{ continueCourse.title }}</h3>
                <div class="continue-meta">
                  <span class="lesson-pill">{{ continueChapter?.title || '暂无章节' }}</span>
                  <span v-if="continueProgress.total" class="practice-pill">
                    <Icon icon="solar:check-circle-linear" />
                    本节已练 {{ continueProgress.practiced }}/{{ continueProgress.total }} 句
                  </span>
                </div>
                <div class="continue-progress-line">
                  <span>课程总进度</span>
                  <strong>{{ getCourseProgressPercent(continueCourse) }}%</strong>
                </div>
                <div class="progress-track">
                  <div :style="{ width: `${getCourseProgressPercent(continueCourse)}%` }"></div>
                </div>
              </div>
              <button type="button" class="continue-btn" @click.stop="openCourse(continueCourse.id)">
                <Icon icon="solar:play-bold" />
                继续
              </button>
            </article>
          </section>

          <section v-if="filteredCourses.length" class="course-grid-section">
            <article
              v-for="(course, idx) in filteredCourses"
              :key="course.id"
              class="mine-course-card group"
              @click="openCourse(course.id)"
            >
              <button
                type="button"
                class="remove-course-btn"
                title="移出我的课程"
                @click.stop="openRemoveConfirm(course)"
              >
                <Icon icon="solar:heart-bold" />
              </button>
              <figure class="course-cover bg-gradient-to-br" :class="getTheme(idx)">
                <img v-if="course.coverUrl" :src="course.coverUrl" :alt="course.title" />
                <div v-else class="fallback-cover">
                  <Icon icon="solar:book-2-bold-duotone" />
                  <span>小鸟英语</span>
                </div>
              </figure>
              <div class="course-body">
                <div class="course-card-meta">
                  <div class="course-study-line">
                    <span>已学 {{ getCourseProgressPercent(course) }}%</span>
                    <i></i>
                    <span>{{ getCompletedChapterCount(course) }}/{{ course.chapters?.length || 0 }} 课节</span>
                  </div>
                  <span>{{ formatRelativeTime(getLastPracticedAt(course)) }}</span>
                </div>
                <div class="course-divider"></div>
                <div class="course-title-row">
                  <h2>{{ course.title }}</h2>
                  <span class="course-level-pill">初级</span>
                </div>
              </div>
            </article>
          </section>

          <div v-else class="mine-empty-panel">
            <Icon icon="solar:magnifer-linear" />
            <h2>没有找到匹配课程</h2>
            <p>换个关键词试试，或者去课程广场添加新的学习内容。</p>
          </div>
        </div>

        <div v-else key="empty" class="mine-empty-panel large">
          <Icon icon="solar:folder-open-linear" />
          <h2>你的课程还空着</h2>
          <p>去课程广场挑一门课程，开始练习后它会自动出现在这里。</p>
          <button type="button" class="mine-add-btn" @click="goPlaza">
            <Icon icon="solar:add-circle-linear" />
            去添加课程
          </button>
        </div>
      </Transition>

      <div v-if="removeConfirmVisible" class="modal modal-open">
        <div class="modal-box max-w-md rounded-xl border border-base-300 bg-base-100 p-5 shadow-xl">
          <h3 class="text-lg font-bold text-base-content">课程删除</h3>
          <p class="mt-3 text-sm leading-6 text-base-content/72">
            确定要删除课程 【{{ removeTargetCourse?.title || '' }}】吗？此操作不可恢复。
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
.mine-page {
  width: min(100%, 1440px);
  max-width: 1440px;
  box-sizing: border-box;
  padding-inline: clamp(0px, 1.1vw, 16px);
  color: var(--color-base-content);
}

.mine-dashboard,
.continue-panel,
.mine-loading-panel,
.mine-empty-panel {
  border: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-base-100) 84%, var(--color-base-200));
  box-shadow: 0 18px 44px color-mix(in srgb, var(--color-base-content) 5%, transparent);
}

.mine-dashboard {
  padding: 24px;
}

.mine-toolbar {
  display: grid;
  grid-template-columns: auto minmax(240px, 560px) auto;
  align-items: center;
  gap: 18px;
}

.mine-title {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.625px;
  line-height: 1.15;
}

.mine-search {
  display: flex;
  height: 48px;
  align-items: center;
  gap: 12px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 45%, transparent);
  border-radius: 10px;
  background: var(--color-base-100);
  padding: 0 16px;
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent);
}

.mine-search input {
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--color-base-content);
  font-size: 14px;
  font-weight: 500;
}

.mine-search input::placeholder {
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
}

.mine-add-btn,
.continue-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: var(--color-primary);
  color: var(--color-primary-content);
  font-size: 15px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  transition: transform 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
}

.mine-add-btn {
  height: 40px;
  padding: 0 15px;
  box-shadow: 0 10px 24px color-mix(in srgb, var(--color-primary) 16%, transparent);
}

.mine-add-btn:hover,
.continue-btn:hover {
  transform: translateY(-1px);
  background: color-mix(in srgb, var(--color-primary) 82%, #000);
}

.mine-stats-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
  margin-top: 22px;
}

.mine-stat-card {
  min-height: 82px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--color-base-200) 68%, var(--color-base-100));
  padding: 16px 12px;
  text-align: center;
}

.mine-stat-card span {
  display: block;
  color: color-mix(in srgb, var(--color-base-content) 52%, transparent);
  font-size: 12px;
  font-weight: 600;
}

.mine-stat-card strong {
  display: block;
  margin-top: 8px;
  color: var(--color-base-content);
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.8px;
  line-height: 1;
}

.mine-stat-card[data-tone='green'] strong { color: #18b981; }
.mine-stat-card[data-tone='blue'] strong { color: #3478f6; }
.mine-stat-card[data-tone='purple'] strong { color: #8057ee; }
.mine-stat-card[data-tone='orange'] strong { color: #f59f00; }

.mine-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(260px, 0.72fr);
  gap: 16px 22px;
  margin-top: 22px;
  padding-top: 20px;
  border-top: 1px dashed color-mix(in srgb, var(--color-base-content) 10%, transparent);
}

.filter-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.filter-row-full {
  grid-column: 1 / -1;
}

.filter-label {
  display: inline-flex;
  min-width: 52px;
  align-items: center;
  gap: 6px;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  font-size: 13px;
  font-weight: 700;
}

.filter-label svg {
  font-size: 16px;
}

.segmented-control {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--color-base-200) 72%, transparent);
  padding: 4px;
}

.segmented-control button {
  min-width: 70px;
  height: 30px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.segmented-control.compact button {
  min-width: 58px;
}

.segmented-control button:hover {
  background: color-mix(in srgb, var(--color-base-100) 70%, transparent);
  color: var(--color-base-content);
}

.segmented-control button.active {
  background: var(--color-primary);
  color: var(--color-primary-content);
  box-shadow: 0 8px 18px color-mix(in srgb, var(--color-primary) 18%, transparent);
}

.mine-loading-panel,
.mine-empty-panel {
  display: grid;
  min-height: 320px;
  place-items: center;
  padding: 48px;
  text-align: center;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
}

.mine-loading-panel {
  gap: 12px;
}

.mine-empty-panel > svg {
  margin: 0 auto 14px;
  color: var(--color-primary);
  font-size: 42px;
}

.mine-empty-panel h2 {
  color: var(--color-base-content);
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.4px;
}

.mine-empty-panel p {
  margin: 10px auto 18px;
  max-width: 420px;
  font-size: 14px;
  line-height: 1.7;
}

.continue-panel {
  border: 0;
  padding: 22px 24px 24px;
}

.continue-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.continue-title,
.continue-actions {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.continue-title h2 {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.35px;
}

.continue-icon {
  display: inline-flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--color-primary);
  color: var(--color-primary-content);
}

.continue-icon svg {
  font-size: 12px;
}

.continue-actions {
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 13px;
  font-weight: 500;
}

.continue-actions button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-primary) 9%, var(--color-base-100));
  color: var(--color-primary);
  height: 32px;
  padding: 0 13px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.continue-card {
  display: grid;
  grid-template-columns: 168px minmax(0, 1fr) auto;
  align-items: center;
  gap: 22px;
  margin-top: 18px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-100) 70%, var(--color-base-200));
  padding: 22px;
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.continue-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 18px 44px color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.continue-cover {
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 10px;
  display: grid;
  place-items: center;
  color: var(--color-primary);
}

.continue-cover img,
.course-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.continue-cover > svg {
  font-size: 42px;
}

.continue-info h3 {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.3px;
}

.continue-meta,
.course-card-meta,
.course-progress-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.continue-meta {
  flex-wrap: wrap;
  margin-top: 10px;
}

.lesson-pill,
.practice-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: 6px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 700;
}

.lesson-pill {
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  color: var(--color-primary);
}

.practice-pill {
  background: color-mix(in srgb, #18b981 12%, var(--color-base-100));
  color: #118660;
}

.continue-progress-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 560px;
  margin-top: 14px;
  color: color-mix(in srgb, var(--color-base-content) 52%, transparent);
  font-size: 13px;
  font-weight: 600;
}

.continue-progress-line strong {
  color: var(--color-base-content);
  font-size: 18px;
}

.progress-track {
  height: 7px;
  max-width: 560px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-base-content) 9%, transparent);
}

.progress-track > div {
  height: 100%;
  border-radius: inherit;
  background: var(--color-primary);
  transition: width 0.24s ease;
}

.continue-btn {
  height: 44px;
  padding: 0 22px;
}

.course-grid-section {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}

.mine-course-card {
  position: relative;
  overflow: hidden;
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-base-100) 88%, var(--color-base-200));
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.mine-course-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 16px 34px color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.course-cover {
  aspect-ratio: 16 / 8.65;
  overflow: hidden;
  border-radius: 16px 16px 0 0;
}

.fallback-cover {
  display: grid;
  height: 100%;
  place-items: center;
  color: var(--color-primary);
  font-weight: 800;
}

.fallback-cover svg {
  font-size: 42px;
}

.course-body {
  padding: 16px 18px 20px;
}

.course-body h2 {
  min-width: 0;
  color: var(--color-base-content);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.32;
  letter-spacing: -0.2px;
}

.course-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 13px;
  font-weight: 600;
}

.course-study-line {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
}

.course-study-line span:first-child {
  color: color-mix(in srgb, var(--color-base-content) 88%, transparent);
  font-weight: 700;
}

.course-study-line i {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-base-content) 22%, transparent);
}

.course-divider {
  height: 1px;
  margin: 14px 0 16px;
  background: color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.course-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.course-level-pill {
  flex: 0 0 auto;
  border-radius: 8px;
  background: color-mix(in srgb, #22c55e 12%, var(--color-base-100));
  color: #15945a;
  padding: 5px 9px;
  font-size: 13px;
  font-weight: 600;
}

.remove-course-btn {
  position: absolute;
  z-index: 3;
  top: 10px;
  right: 10px;
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-base-100) 84%, transparent);
  color: #e25555;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.16s ease, transform 0.16s ease, background 0.16s ease;
}

.mine-course-card:hover .remove-course-btn {
  opacity: 1;
}

.remove-course-btn:hover {
  transform: scale(1.12);
  background: var(--color-base-100);
}

.view-fade-enter-active,
.view-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.view-fade-enter-from,
.view-fade-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

:root[data-theme='dark'] .mine-dashboard,
:root[data-theme='dark'] .continue-panel,
:root[data-theme='dark'] .mine-loading-panel,
:root[data-theme='dark'] .mine-empty-panel {
  background: color-mix(in srgb, var(--color-base-100) 78%, var(--color-base-200));
  border-color: color-mix(in srgb, var(--color-base-content) 10%, transparent);
}

:root[data-theme='dark'] .mine-search,
:root[data-theme='dark'] .mine-course-card,
:root[data-theme='dark'] .continue-card {
  background: color-mix(in srgb, var(--color-base-100) 72%, var(--color-base-200));
}

:root[data-theme='dark'] .practice-pill {
  color: #5ee0ad;
}

@media (max-width: 1280px) {
  .mine-toolbar {
    grid-template-columns: 1fr;
  }

  .mine-stats-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .mine-filters {
    grid-template-columns: 1fr;
  }

  .course-grid-section {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .mine-page {
    padding-inline: 0;
  }

  .mine-dashboard,
  .continue-panel {
    padding: 20px;
  }

  .mine-stats-grid,
  .course-grid-section {
    grid-template-columns: 1fr;
  }

  .course-body {
    padding: 16px 18px 20px;
  }

  .course-card-meta,
  .course-level-pill {
    font-size: 13px;
  }

  .course-body h2 {
    font-size: 16px;
  }

  .continue-card {
    grid-template-columns: 1fr;
  }

  .continue-btn {
    width: 100%;
  }
}
</style>
