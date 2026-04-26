<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { useQuery } from '@tanstack/vue-query';
import { computed } from 'vue';
import { chapterApi, courseApi, courseCategoryApi, sentenceApi, userApi } from '@/api/content';

const courses = useQuery({ queryKey: ['courses'], queryFn: () => courseApi.list() });
const categories = useQuery({ queryKey: ['categories'], queryFn: () => courseCategoryApi.list() });
const chapters = useQuery({ queryKey: ['chapters'], queryFn: () => chapterApi.list() });
const sentences = useQuery({ queryKey: ['sentences'], queryFn: () => sentenceApi.list() });
const users = useQuery({ queryKey: ['users'], queryFn: () => userApi.list() });

const stats = computed(() => [
  { label: '课程', value: courses.data.value?.length || 0, icon: 'lucide:book-open' },
  { label: '章节', value: chapters.data.value?.length || 0, icon: 'lucide:library' },
  { label: '句子', value: sentences.data.value?.length || 0, icon: 'lucide:captions' },
  { label: '分类', value: categories.data.value?.length || 0, icon: 'lucide:folder-tree' },
  { label: '用户', value: users.data.value?.length || 0, icon: 'lucide:users' },
]);
</script>

<template>
  <section class="dashboard-page">
    <div class="intro page-card">
      <div>
        <p class="kicker">Content OS</p>
        <h2>新版后台骨架已就绪</h2>
        <p>普通管理保持轻量，课程一体化进入独立工作台。所有视觉规则以 DESIGN.md 为准。</p>
      </div>
      <NButton type="primary" size="large" @click="$router.push('/studio')">进入课程一体化</NButton>
    </div>

    <div class="stat-grid">
      <article v-for="item in stats" :key="item.label" class="stat-card page-card">
        <Icon :icon="item.icon" width="22" />
        <strong>{{ item.value }}</strong>
        <span>{{ item.label }}</span>
      </article>
    </div>

    <div class="principles page-card">
      <h3>重构原则</h3>
      <div class="principle-grid">
        <p><b>内容优先</b><span>课程、章节、句子都围绕“快速生产可练习内容”。</span></p>
        <p><b>少弹窗</b><span>核心编辑动作进入页面内完成，弹窗只做确认和轻量录入。</span></p>
        <p><b>轻边界</b><span>用留白、字号、轻背景建立秩序，不再堆叠重卡片。</span></p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dashboard-page {
  display: grid;
  gap: 18px;
}

.intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 30px;
}

.intro h2 {
  margin: 8px 0 0;
  font-size: 34px;
  letter-spacing: -1px;
}

.intro p:not(.kicker) {
  max-width: 680px;
  margin: 10px 0 0;
  color: var(--admin-muted);
  line-height: 1.7;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px;
}

.stat-card {
  padding: 20px;
}

.stat-card svg {
  color: var(--admin-blue);
}

.stat-card strong {
  display: block;
  margin-top: 18px;
  font-size: 34px;
  letter-spacing: -1px;
}

.stat-card span {
  color: var(--admin-muted);
  font-size: 13px;
}

.principles {
  padding: 26px;
}

.principles h3 {
  margin: 0 0 18px;
  font-size: 22px;
}

.principle-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.principle-grid p {
  margin: 0;
  border-radius: 12px;
  background: var(--admin-surface-soft);
  padding: 18px;
}

.principle-grid b,
.principle-grid span {
  display: block;
}

.principle-grid span {
  margin-top: 8px;
  color: var(--admin-muted);
  line-height: 1.6;
}

@media (max-width: 1100px) {
  .stat-grid,
  .principle-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
