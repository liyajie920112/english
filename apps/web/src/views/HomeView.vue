<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getLearnedCoursesOverview, getReviewBook } from '../api/content';
import type { LearnedCourseOverview, ReviewBookItem } from '../api/types';
import WebShell from '../components/WebShell.vue';
import { writePracticeLaunch } from '../utils/practiceLaunch';

const router = useRouter();
const courses = ref<LearnedCourseOverview[]>([]);
const reviewItems = ref<ReviewBookItem[]>([]);
const loading = ref(true);
const errorMessage = ref('');

onMounted(loadHomeData);

async function loadHomeData() {
  loading.value = true;
  errorMessage.value = '';
  try {
    const [courseResult, reviewResult] = await Promise.allSettled([getLearnedCoursesOverview(), getReviewBook()]);
    if (courseResult.status === 'fulfilled') courses.value = courseResult.value;
    else throw courseResult.reason;
    reviewItems.value = reviewResult.status === 'fulfilled' ? reviewResult.value : [];
  } catch (error: any) {
    errorMessage.value = error?.message || '主页加载失败，请稍后重试';
  } finally {
    loading.value = false;
  }
}

function lastPracticedTime(course: LearnedCourseOverview) {
  return course.lastPracticedAt ? new Date(course.lastPracticedAt).getTime() : 0;
}

const sortedCourses = computed(() =>
  [...courses.value].sort((a, b) => {
    const timeDiff = lastPracticedTime(b) - lastPracticedTime(a);
    if (timeDiff !== 0) return timeDiff;
    return (b.progressPercent || 0) - (a.progressPercent || 0);
  }),
);

const continueCourse = computed(() => sortedCourses.value[0] || null);
const continueChapter = computed(() => continueCourse.value?.continueChapter || null);
const quickCourses = computed(() => sortedCourses.value.slice(0, 4));
const recentReviewItems = computed(() => reviewItems.value.slice(0, 3));
const joinedCourseCount = computed(() => courses.value.length);
const completedChapterCount = computed(() => courses.value.reduce((sum, course) => sum + (course.completedChapterCount || 0), 0));
const todayPracticeSeconds = computed(() => courses.value.reduce((sum, course) => sum + (course.todayPracticeSeconds || 0), 0));
const totalChapterCount = computed(() => courses.value.reduce((sum, course) => sum + (course.chapterCount || 0), 0));

const overviewStats = computed(() => [
  {
    label: '今日时长',
    value: formatDuration(todayPracticeSeconds.value),
    icon: 'solar:clock-circle-linear',
    tone: 'blue',
  },
  {
    label: '已加入课程',
    value: joinedCourseCount.value,
    icon: 'solar:book-bookmark-linear',
    tone: 'ink',
  },
  {
    label: '完成章节',
    value: `${completedChapterCount.value}/${totalChapterCount.value}`,
    icon: 'solar:check-circle-linear',
    tone: 'green',
  },
  {
    label: '待复习句子',
    value: reviewItems.value.length,
    icon: 'solar:notebook-bookmark-linear',
    tone: 'orange',
  },
]);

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

function goMine() {
  router.push({ name: 'mine' });
}

function goPlaza() {
  router.push({ name: 'plaza' });
}

function goReviewBook() {
  router.push({ name: 'review-book' });
}

function openCourse(coursePublicId: string) {
  router.push({ name: 'course-mine', params: { coursePublicId } });
}

function startContinueLearning() {
  if (!continueCourse.value) {
    goPlaza();
    return;
  }

  if (!continueChapter.value) {
    openCourse(continueCourse.value.publicId);
    return;
  }

  writePracticeLaunch(continueChapter.value.publicId, {
    coursePublicId: continueCourse.value.publicId,
    source: 'mine',
    start: 'resume',
  });
  router.push({ name: 'practice', params: { chapterPublicId: continueChapter.value.publicId } });
}
</script>

<template>
  <WebShell active-menu="home">
    <div class="home-page">
      <Transition name="home-fade" mode="out-in">
        <section v-if="loading" key="loading" class="home-state-panel">
          <span class="loading loading-dots loading-lg text-primary"></span>
          <p>正在整理你的学习桌面...</p>
        </section>

        <section v-else-if="errorMessage" key="error" class="home-state-panel">
          <Icon icon="solar:danger-circle-linear" />
          <h2>主页暂时没有加载出来</h2>
          <p>{{ errorMessage }}</p>
          <button type="button" class="home-primary-btn" @click="loadHomeData">重新加载</button>
        </section>

        <div v-else key="content" class="home-content">
          <section class="today-panel">
            <div class="today-copy">
              <span class="eyebrow">TODAY</span>
              <h1>今天继续哪一课？</h1>
              <p v-if="continueCourse && continueChapter">
                上次学到「{{ continueChapter.title }}」，继续后会从你的当前进度进入练习。
              </p>
              <p v-else-if="continueCourse">
                你已经加入课程「{{ continueCourse.title }}」，先进入课程详情选择章节开始。
              </p>
              <p v-else>挑一门适合你的课程，今天就从第一句开始。</p>
              <div class="today-actions">
                <button type="button" class="home-primary-btn" @click="startContinueLearning">
                  <Icon icon="solar:play-bold" />
                  {{ continueCourse ? '继续学习' : '去课程商店' }}
                </button>
                <button type="button" class="home-secondary-btn" @click="goMine">
                  <Icon icon="solar:folder-with-files-linear" />
                  查看课程包
                </button>
              </div>
            </div>

            <article class="today-card">
              <div class="today-card-head">
                <span class="today-card-icon"><Icon icon="solar:book-2-bold-duotone" /></span>
                <span>{{ continueCourse ? formatRelativeTime(continueCourse.lastPracticedAt) : '等待开始' }}</span>
              </div>
              <h2>{{ continueCourse?.title || '还没有加入课程' }}</h2>
              <p>{{ continueChapter?.title || '去课程商店挑选一门课程，主页会自动生成学习入口。' }}</p>
              <div class="today-progress-line">
                <span>课程进度</span>
                <strong>{{ continueCourse?.progressPercent || 0 }}%</strong>
              </div>
              <div class="home-progress-track">
                <div :style="{ width: `${continueCourse?.progressPercent || 0}%` }"></div>
              </div>
              <div v-if="continueChapter" class="sentence-chip">
                <Icon icon="solar:check-circle-linear" />
                本节已练 {{ continueChapter.practicedSentenceCount || 0 }}/{{ continueChapter.sentenceCount || 0 }} 句
              </div>
            </article>
          </section>

          <section class="overview-grid">
            <article v-for="item in overviewStats" :key="item.label" class="overview-card" :data-tone="item.tone">
              <span class="overview-icon"><Icon :icon="item.icon" /></span>
              <div>
                <p>{{ item.label }}</p>
                <strong>{{ item.value }}</strong>
              </div>
            </article>
          </section>

          <div class="home-main-grid">
            <section class="review-panel">
              <div class="section-head">
                <div>
                  <span class="eyebrow">REVIEW</span>
                  <h2>复习提醒</h2>
                </div>
                <button type="button" @click="goReviewBook">进入复习本</button>
              </div>

              <div v-if="recentReviewItems.length" class="review-list">
                <article v-for="item in recentReviewItems" :key="item.sentencePublicId" class="review-item" @click="goReviewBook">
                  <div class="review-count">{{ item.wrongCount }}</div>
                  <div class="review-text">
                    <strong>{{ item.sentence.englishText }}</strong>
                    <p>{{ item.sentence.chineseText || item.sentence.chapter.title }}</p>
                  </div>
                </article>
              </div>
              <div v-else class="soft-empty">
                <Icon icon="solar:cup-first-linear" />
                <p>今天没有待复习句子，保持这个节奏就很好。</p>
              </div>
            </section>

            <section class="discover-panel">
              <span class="eyebrow">DISCOVER</span>
              <h2>发现新课程</h2>
              <p>课程商店会继续补充适合不同阶段的英语练习内容。想换个主题时，可以从这里开始。</p>
              <button type="button" class="home-secondary-btn" @click="goPlaza">
                <Icon icon="solar:shop-2-linear" />
                去课程商店看看
              </button>
            </section>
          </div>

          <section class="quick-course-panel">
            <div class="section-head">
              <div>
                <span class="eyebrow">MY COURSES</span>
                <h2>我的课程快捷入口</h2>
              </div>
              <button type="button" @click="goMine">全部课程</button>
            </div>

            <div v-if="quickCourses.length" class="quick-course-grid">
              <article v-for="course in quickCourses" :key="course.publicId" class="quick-course-card" @click="openCourse(course.publicId)">
                <figure>
                  <img v-if="course.coverUrl" :src="course.coverUrl" :alt="course.title" />
                  <Icon v-else icon="solar:book-2-bold-duotone" />
                </figure>
                <div class="quick-course-body">
                  <span>{{ course.completedChapterCount }}/{{ course.chapterCount }} 课节</span>
                  <h3>{{ course.title }}</h3>
                  <div class="home-progress-track small">
                    <div :style="{ width: `${course.progressPercent || 0}%` }"></div>
                  </div>
                </div>
              </article>
            </div>
            <div v-else class="soft-empty wide">
              <Icon icon="solar:folder-open-linear" />
              <p>课程包还是空的。添加课程后，这里会显示最常用的学习入口。</p>
            </div>
          </section>
        </div>
      </Transition>
    </div>
  </WebShell>
</template>

<style scoped>
.home-page {
  width: min(100%, 1440px);
  max-width: 1440px;
  margin: 0 auto;
  color: var(--color-base-content);
}

.home-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.today-panel,
.overview-card,
.review-panel,
.discover-panel,
.quick-course-panel,
.home-state-panel {
  border: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 84%, var(--color-base-200));
  box-shadow: 0 18px 44px color-mix(in srgb, var(--color-base-content) 5%, transparent);
}

.today-panel {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(320px, 430px);
  gap: 24px;
  overflow: hidden;
  border-radius: 18px;
  padding: clamp(24px, 3vw, 42px);
}

.today-panel::before {
  content: '';
  position: absolute;
  inset: auto -8% -44% 42%;
  height: 300px;
  border-radius: 999px;
  background: radial-gradient(circle, color-mix(in srgb, var(--color-primary) 20%, transparent), transparent 68%);
  pointer-events: none;
}

.today-copy,
.today-card {
  position: relative;
  z-index: 1;
}

.eyebrow {
  display: inline-flex;
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.24em;
}

.today-copy h1 {
  margin-top: 14px;
  max-width: 720px;
  font-size: clamp(34px, 4vw, 56px);
  font-weight: 750;
  line-height: 1.02;
  letter-spacing: -1.5px;
}

.today-copy p {
  margin-top: 16px;
  max-width: 620px;
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
  font-size: 16px;
  font-weight: 500;
  line-height: 1.8;
}

.today-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 26px;
}

.home-primary-btn,
.home-secondary-btn {
  display: inline-flex;
  height: 42px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 8px;
  padding: 0 17px;
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  transition: transform 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
}

.home-primary-btn {
  border: 1px solid transparent;
  background: var(--color-primary);
  color: var(--color-primary-content);
  box-shadow: 0 12px 26px color-mix(in srgb, var(--color-primary) 18%, transparent);
}

.home-secondary-btn {
  border: 1px solid color-mix(in srgb, var(--color-base-content) 9%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 76%, transparent);
  color: var(--color-base-content);
}

.home-primary-btn:hover,
.home-secondary-btn:hover {
  transform: translateY(-1px);
}

.home-primary-btn:hover {
  background: color-mix(in srgb, var(--color-primary) 82%, #000);
}

.today-card {
  align-self: stretch;
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-base-100) 82%, transparent);
  padding: 22px;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-base-content) 7%, transparent);
}

.today-card-head,
.today-progress-line,
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.today-card-head {
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 13px;
  font-weight: 600;
}

.today-card-icon {
  display: inline-grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-primary) 12%, var(--color-base-100));
  color: var(--color-primary);
  font-size: 22px;
}

.today-card h2 {
  margin-top: 22px;
  font-size: 22px;
  font-weight: 750;
  line-height: 1.25;
  letter-spacing: -0.4px;
}

.today-card p {
  min-height: 48px;
  margin-top: 10px;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  font-size: 14px;
  line-height: 1.7;
}

.today-progress-line {
  margin-top: 18px;
  color: color-mix(in srgb, var(--color-base-content) 52%, transparent);
  font-size: 13px;
  font-weight: 700;
}

.today-progress-line strong {
  color: var(--color-base-content);
  font-size: 20px;
}

.home-progress-track {
  height: 7px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-base-content) 9%, transparent);
}

.home-progress-track > div {
  height: 100%;
  border-radius: inherit;
  background: var(--color-primary);
  transition: width 0.24s ease;
}

.home-progress-track.small {
  height: 5px;
  margin-top: 12px;
}

.sentence-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 16px;
  border-radius: 999px;
  background: color-mix(in srgb, #18b981 12%, var(--color-base-100));
  color: #118660;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 700;
}

.overview-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.overview-card {
  display: flex;
  min-height: 98px;
  align-items: center;
  gap: 14px;
  border-radius: 14px;
  padding: 18px;
}

.overview-icon {
  display: inline-grid;
  width: 44px;
  height: 44px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 13px;
  color: var(--tone-color, var(--color-primary));
  background: color-mix(in srgb, var(--tone-color, var(--color-primary)) 12%, var(--color-base-100));
  font-size: 23px;
}

.overview-card[data-tone='blue'] { --tone-color: var(--color-primary); }
.overview-card[data-tone='green'] { --tone-color: #18b981; }
.overview-card[data-tone='orange'] { --tone-color: #f59e0b; }
.overview-card[data-tone='ink'] { --tone-color: color-mix(in srgb, var(--color-base-content) 78%, transparent); }

.overview-card p {
  color: color-mix(in srgb, var(--color-base-content) 52%, transparent);
  font-size: 12px;
  font-weight: 700;
}

.overview-card strong {
  display: block;
  margin-top: 5px;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.7px;
}

.home-main-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(280px, 0.65fr);
  gap: 16px;
}

.review-panel,
.discover-panel,
.quick-course-panel {
  border-radius: 16px;
  padding: 22px;
}

.section-head h2,
.discover-panel h2 {
  margin-top: 6px;
  font-size: 22px;
  font-weight: 750;
  letter-spacing: -0.45px;
}

.section-head button {
  height: 32px;
  border: 0;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-primary) 9%, var(--color-base-100));
  color: var(--color-primary);
  padding: 0 13px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.review-list {
  display: grid;
  gap: 10px;
  margin-top: 18px;
}

.review-item {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  gap: 12px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-200) 62%, var(--color-base-100));
  padding: 13px;
  cursor: pointer;
  transition: transform 0.16s ease, background 0.16s ease;
}

.review-item:hover {
  transform: translateY(-1px);
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-base-100));
}

.review-count {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 999px;
  background: color-mix(in srgb, #f59e0b 12%, var(--color-base-100));
  color: #b35c00;
  font-size: 14px;
  font-weight: 800;
}

.review-text {
  min-width: 0;
}

.review-text strong {
  display: block;
  overflow: hidden;
  color: var(--color-base-content);
  font-size: 14px;
  font-weight: 750;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.review-text p,
.discover-panel p {
  margin-top: 5px;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  font-size: 13px;
  line-height: 1.65;
}

.discover-panel {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  background:
    radial-gradient(circle at 90% 12%, color-mix(in srgb, var(--color-primary) 14%, transparent), transparent 34%),
    color-mix(in srgb, var(--color-base-100) 84%, var(--color-base-200));
}

.discover-panel .home-secondary-btn {
  margin-top: auto;
}

.quick-course-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-top: 18px;
}

.quick-course-card {
  overflow: hidden;
  border-radius: 14px;
  background: color-mix(in srgb, var(--color-base-100) 88%, var(--color-base-200));
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.quick-course-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 16px 34px color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.quick-course-card figure {
  display: grid;
  aspect-ratio: 16 / 9;
  place-items: center;
  overflow: hidden;
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-200));
  color: var(--color-primary);
  font-size: 42px;
}

.quick-course-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.quick-course-body {
  padding: 14px;
}

.quick-course-body span {
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 12px;
  font-weight: 700;
}

.quick-course-body h3 {
  display: -webkit-box;
  min-height: 42px;
  margin-top: 8px;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-size: 15px;
  font-weight: 650;
  line-height: 1.4;
}

.soft-empty,
.home-state-panel {
  display: grid;
  place-items: center;
  text-align: center;
}

.soft-empty {
  min-height: 160px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-200) 58%, var(--color-base-100));
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  padding: 24px;
}

.soft-empty.wide {
  margin-top: 18px;
}

.soft-empty svg {
  margin-bottom: 10px;
  color: var(--color-primary);
  font-size: 34px;
}

.home-state-panel {
  min-height: 420px;
  border-radius: 16px;
  padding: 48px;
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

.home-state-panel > svg {
  margin-bottom: 14px;
  color: #ef4444;
  font-size: 44px;
}

.home-state-panel h2 {
  color: var(--color-base-content);
  font-size: 22px;
  font-weight: 800;
}

.home-state-panel p {
  margin-top: 8px;
  font-size: 14px;
}

.home-state-panel .home-primary-btn {
  margin-top: 20px;
}

.home-fade-enter-active,
.home-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.home-fade-enter-from,
.home-fade-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

:root[data-theme='dark'] .today-panel,
:root[data-theme='dark'] .overview-card,
:root[data-theme='dark'] .review-panel,
:root[data-theme='dark'] .discover-panel,
:root[data-theme='dark'] .quick-course-panel,
:root[data-theme='dark'] .home-state-panel {
  background: color-mix(in srgb, var(--color-base-100) 78%, var(--color-base-200));
  border-color: color-mix(in srgb, var(--color-base-content) 10%, transparent);
}

:root[data-theme='dark'] .today-card,
:root[data-theme='dark'] .quick-course-card {
  background: color-mix(in srgb, var(--color-base-100) 72%, var(--color-base-200));
}

:root[data-theme='dark'] .sentence-chip {
  color: #5ee0ad;
}

@media (max-width: 1180px) {
  .today-panel,
  .home-main-grid {
    grid-template-columns: 1fr;
  }

  .overview-grid,
  .quick-course-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .today-panel,
  .review-panel,
  .discover-panel,
  .quick-course-panel {
    padding: 20px;
  }

  .overview-grid,
  .quick-course-grid {
    grid-template-columns: 1fr;
  }

  .today-actions,
  .home-primary-btn,
  .home-secondary-btn {
    width: 100%;
  }
}
</style>
