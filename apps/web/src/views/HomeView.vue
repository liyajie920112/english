<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getCourses } from '../api/content';
import type { Course } from '../api/types';
import WebShell from '../components/WebShell.vue';

const router = useRouter();
const courses = ref<Course[]>([]);
const loading = ref(false);
const activeTab = ref('recommend');
const keyword = ref('');

onMounted(async () => {
  loading.value = true;
  try {
    courses.value = await getCourses();
  } finally {
    loading.value = false;
  }
});

function openCourse(courseId: number) {
  router.push({ name: 'course', params: { courseId } });
}

const filteredCourses = computed(() =>
  courses.value.filter((course) => {
    const q = keyword.value.trim().toLowerCase();
    if (!q) return true;
    return (
      course.title.toLowerCase().includes(q) ||
      (course.description || '').toLowerCase().includes(q)
    );
  }),
);
</script>

<template>
  <WebShell active-menu="market">
    <section class="main-top">
      <div class="tabs">
        <button
          v-for="tab in [
            { key: 'recommend', label: '推荐' },
            { key: 'featured', label: '精选' },
            { key: 'community', label: '社区' },
          ]"
          :key="tab.key"
          :class="['tab-item', { active: activeTab === tab.key }]"
          type="button"
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>
      <div class="search-wrap">
        <input v-model="keyword" type="text" placeholder="搜索课程包..." />
      </div>
    </section>

    <section class="content">
      <div class="section-head">
        <h2>推荐课程</h2>
        <p>精选优质课程，点击即可进入章节练习</p>
      </div>

      <p v-if="loading" class="status">加载中...</p>
      <div v-else class="course-grid">
        <article
          v-for="(course, idx) in filteredCourses"
          :key="course.id"
          class="course-card"
          @click="openCourse(course.id)"
        >
          <div
            class="card-cover"
            :style="{
              background: `linear-gradient(140deg, hsl(${(idx * 43) % 360} 75% 78%), hsl(${(idx * 37 + 90) % 360} 74% 66%))`,
            }"
          >
            <span class="badge">推荐</span>
          </div>
          <div class="card-body">
            <h3>{{ course.title }}</h3>
            <p>{{ course.description || '按章节完成句子听写与口语练习。' }}</p>
            <button type="button">进入课程</button>
          </div>
        </article>
      </div>
    </section>
  </WebShell>
</template>

<style scoped>
.main-top {
  border: 1px solid #e6e8ef;
  border-radius: 12px;
  background: white;
  padding: 10px 14px;
  display: grid;
  gap: 12px;
}

.tabs {
  display: flex;
  gap: 18px;
}

.tab-item {
  border: 0;
  background: transparent;
  padding: 8px 2px;
  border-bottom: 2px solid transparent;
  color: #475569;
  cursor: pointer;
}

.tab-item.active {
  border-bottom-color: var(--accent);
  color: #111827;
  font-weight: 600;
}

.search-wrap input {
  width: min(620px, 100%);
  border: 1px solid #e2e8f0;
  border-radius: 9px;
  padding: 10px 12px;
  background: #f8fafc;
}

.content {
  margin-top: 14px;
  border: 1px solid #e6e8ef;
  border-radius: 12px;
  background: #ffffff;
  padding: 16px;
}

.section-head h2 {
  margin: 0;
}

.section-head p {
  margin: 6px 0 0;
  color: #64748b;
}

.status {
  color: #64748b;
}

.course-grid {
  margin-top: 16px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 14px;
}

.course-card {
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  overflow: hidden;
  background: #fff;
  cursor: pointer;
}

.card-cover {
  height: 152px;
  position: relative;
}

.badge {
  position: absolute;
  right: 10px;
  top: 10px;
  background: #10b981;
  color: white;
  font-size: 12px;
  border-radius: 999px;
  padding: 4px 10px;
}

.card-body {
  padding: 12px;
}

.card-body h3 {
  margin: 0;
  font-size: 20px;
}

.card-body p {
  color: #64748b;
  margin: 8px 0 10px;
  min-height: 40px;
}

.card-body button {
  border: 0;
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
  background: linear-gradient(120deg, var(--accent), var(--accent-strong));
  color: white;
}
</style>
