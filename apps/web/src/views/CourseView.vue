<script setup lang="ts">
import { courseIdParamSchema } from '@english/schemas';
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getCourse } from '../api/content';
import type { Course } from '../api/types';
import WebShell from '../components/WebShell.vue';

const route = useRoute();
const router = useRouter();
const course = ref<Course | null>(null);
const activeTab = ref<'outline' | 'reviews'>('outline');

const courseId = computed(() => {
  const parsed = courseIdParamSchema.safeParse({ courseId: route.params.courseId });
  return parsed.success ? parsed.data.courseId : 0;
});

onMounted(async () => {
  if (!courseId.value) return;
  course.value = await getCourse(courseId.value);
});

function startPractice(chapterId: number) {
  router.push({ name: 'practice', params: { chapterId } });
}

function backToMarket() {
  router.push({ name: 'home' });
}
</script>

<template>
  <WebShell active-menu="market">
    <div class="course-page">
      <header class="page-head">
        <button type="button" class="back-btn" @click="backToMarket">← 课程详情</button>
        <div class="head-actions">
          <button type="button" class="ghost">全部</button>
          <button type="button" class="ghost">正序</button>
          <button type="button" class="primary">推荐好友</button>
        </div>
      </header>

      <section class="overview-card">
        <div class="cover-block">
          <span>课程封面</span>
        </div>
        <div class="overview-main">
          <h1>{{ course?.title || '课程详情' }}</h1>
          <p>{{ course?.description || '按章节完成句子听写和发音训练。' }}</p>
          <div class="chips">
            <span class="chip">精选</span>
            <span class="chip">可练习</span>
          </div>
          <div class="progress-row">
            <div class="progress-track">
              <div class="progress-value" :style="{ width: course?.chapters?.length ? '12%' : '0%' }" />
            </div>
            <small>{{ course?.chapters?.length || 0 }} 章</small>
          </div>
        </div>
        <div class="overview-side">
          <button
            v-if="course?.chapters?.length"
            type="button"
            class="continue-btn"
            @click="startPractice(course.chapters[0].id)"
          >
            继续学习
          </button>
        </div>
      </section>

      <section class="outline-card">
        <div class="tabs">
          <button
            type="button"
            :class="['tab-btn', { active: activeTab === 'outline' }]"
            @click="activeTab = 'outline'"
          >
            大纲
          </button>
          <button
            type="button"
            :class="['tab-btn', { active: activeTab === 'reviews' }]"
            @click="activeTab = 'reviews'"
          >
            评价
          </button>
        </div>

        <div v-if="activeTab === 'outline'" class="chapter-grid">
          <article
            v-for="(chapter, idx) in course?.chapters || []"
            :key="chapter.id"
            class="chapter-card"
          >
            <span class="chapter-index">#{{ idx + 1 }}</span>
            <h3>{{ chapter.title }}</h3>
            <p>{{ chapter.description || '本章节包含多个句子练习。' }}</p>
            <div class="chapter-meta">
              <span>{{ 6 + idx * 2 }} 分钟</span>
              <span>{{ idx < 2 ? '最近学习' : '待开始' }}</span>
            </div>
            <button type="button" @click="startPractice(chapter.id)">开始练习</button>
          </article>
        </div>
        <div v-else class="empty-reviews">评价功能建设中</div>
      </section>
    </div>
  </WebShell>
</template>

<style scoped>
.course-page {
  display: grid;
  gap: 14px;
}

.page-head {
  border: 1px solid #e6e8ef;
  border-radius: 12px;
  background: #fff;
  padding: 10px 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.back-btn {
  border: 0;
  background: transparent;
  font-size: 30px;
  font-weight: 600;
  color: #111827;
  cursor: pointer;
}

.head-actions {
  display: flex;
  gap: 8px;
}

.ghost,
.primary {
  border-radius: 10px;
  padding: 8px 12px;
  cursor: pointer;
}

.ghost {
  border: 1px solid #e2e8f0;
  background: #fff;
  color: #334155;
}

.primary {
  border: 0;
  background: linear-gradient(120deg, var(--accent), var(--accent-strong));
  color: #fff;
}

.overview-card {
  border: 1px solid #e5e7eb;
  border-radius: 16px;
  background: #fff;
  padding: 20px;
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr) auto;
  gap: 18px;
  align-items: center;
}

.cover-block {
  height: 154px;
  border-radius: 16px;
  border: 8px solid #fb923c;
  background: #fde7d7;
  display: grid;
  place-items: center;
  color: #c2410c;
  font-weight: 700;
}

.overview-main h1 {
  font-size: clamp(28px, 3vw, 46px);
}

.overview-main p {
  margin-top: 8px;
  color: #64748b;
  line-height: 1.5;
}

.chips {
  margin-top: 10px;
  display: flex;
  gap: 8px;
}

.chip {
  border-radius: 999px;
  border: 1px solid #e9d5ff;
  background: color-mix(in srgb, var(--accent) 10%, #fff);
  color: var(--accent-strong);
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 600;
}

.progress-row {
  margin-top: 16px;
  display: grid;
  gap: 6px;
}

.progress-track {
  height: 10px;
  border-radius: 999px;
  overflow: hidden;
  background: color-mix(in srgb, var(--accent) 16%, #fff);
}

.progress-value {
  height: 100%;
  background: linear-gradient(120deg, var(--accent), var(--accent-strong));
}

.progress-row small {
  color: #64748b;
}

.overview-side {
  align-self: flex-start;
}

.continue-btn {
  border: 0;
  border-radius: 10px;
  padding: 10px 16px;
  background: linear-gradient(120deg, var(--accent), var(--accent-strong));
  color: #fff;
  cursor: pointer;
}

.outline-card {
  border: 1px solid #e5e7eb;
  border-radius: 16px;
  background: #fff;
  padding: 18px;
}

.tabs {
  display: flex;
  gap: 14px;
  border-bottom: 1px solid #e5e7eb;
  margin-bottom: 14px;
}

.tab-btn {
  border: 0;
  background: transparent;
  padding: 8px 2px;
  font-size: 22px;
  color: #64748b;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}

.tab-btn.active {
  color: #111827;
  border-bottom-color: #111827;
}

.chapter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 14px;
}

.chapter-card {
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  padding: 16px;
  position: relative;
  min-height: 190px;
  display: grid;
  align-content: space-between;
  gap: 10px;
}

.chapter-card h3 {
  font-size: 34px;
  line-height: 1.12;
}

.chapter-card p {
  color: #64748b;
  line-height: 1.45;
}

.chapter-index {
  position: absolute;
  right: 12px;
  top: 12px;
  border-radius: 8px;
  padding: 4px 8px;
  background: #f3f4f6;
  color: #6b7280;
  font-weight: 600;
}

.chapter-meta {
  display: flex;
  gap: 10px;
  color: #6b7280;
  font-size: 13px;
}

.chapter-card button {
  width: fit-content;
  border: 0;
  border-radius: 9px;
  padding: 7px 12px;
  background: color-mix(in srgb, var(--accent) 14%, #fff);
  color: var(--accent-strong);
  font-weight: 600;
  cursor: pointer;
}

.empty-reviews {
  padding: 32px 0;
  color: #64748b;
}

@media (max-width: 1200px) {
  .overview-card {
    grid-template-columns: 1fr;
  }

  .overview-side {
    align-self: auto;
  }

  .chapter-card h3 {
    font-size: 28px;
  }
}

@media (max-width: 780px) {
  .page-head {
    flex-direction: column;
    align-items: flex-start;
  }

  .back-btn {
    font-size: 24px;
  }

  .tab-btn {
    font-size: 18px;
  }

  .chapter-card h3 {
    font-size: 24px;
  }
}
</style>
