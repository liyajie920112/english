<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { useQuery } from '@tanstack/vue-query';
import { computed } from 'vue';
import { courseApi } from '@/api/content';

const courses = useQuery({ queryKey: ['studio-courses'], queryFn: () => courseApi.list() });
const courseRows = computed(() => courses.data.value || []);
</script>

<template>
  <section class="studio-page">
    <header class="studio-hero page-card">
      <div>
        <p class="kicker">Studio</p>
        <h2 class="page-title">课程一体化工作台</h2>
        <p class="page-subtitle">从课程进入章节，再处理句子、AI 拆分、逐词信息和练习单元。</p>
      </div>
      <NButton type="primary" @click="$router.push('/courses')"><template #icon><Icon icon="lucide:settings-2" /></template>管理课程资料</NButton>
    </header>

    <NSpin :show="courses.isLoading.value">
      <div class="studio-grid">
        <article
          v-for="course in courseRows"
          :key="course.id"
          class="studio-course page-card"
          @click="course.publicId && $router.push(`/studio/courses/${course.publicId}`)"
        >
          <div class="cover" :style="{ backgroundImage: course.coverUrl ? `url(${course.coverUrl})` : undefined }">
            <span v-if="!course.coverUrl">{{ course.title.slice(0, 2) }}</span>
          </div>
          <div class="body">
            <NTag size="small" round>课程</NTag>
            <h3>{{ course.title }}</h3>
            <p>{{ course.description || '进入章节工作台，开始组织课程内容。' }}</p>
            <b>进入章节 <Icon icon="lucide:arrow-right" width="15" /></b>
          </div>
        </article>
      </div>
    </NSpin>
  </section>
</template>

<style scoped>
.studio-page { display: grid; gap: 18px; }
.studio-hero { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 26px; }
.studio-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.studio-course { overflow: hidden; transition: transform 180ms ease, box-shadow 180ms ease; }
.studio-course:hover { transform: translateY(-2px); box-shadow: var(--admin-shadow-deep); }
.cover { display: grid; aspect-ratio: 16 / 9; place-items: center; background: linear-gradient(135deg, #f2f9ff, #f6f5f4); background-size: cover; background-position: center; }
.cover span { color: var(--admin-blue); font-size: 34px; font-weight: 700; }
.body { padding: 17px; }
.body h3 { margin: 12px 0 0; font-size: 19px; letter-spacing: -0.25px; }
.body p { min-height: 48px; margin: 8px 0 16px; color: var(--admin-muted); line-height: 1.6; }
.body b { display: inline-flex; align-items: center; gap: 6px; color: var(--admin-blue); font-size: 14px; }
</style>
