<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { chapterApi, courseApi, sentenceApi, userApi } from '../api/content';

const loading = ref(false);
const stats = ref({ users: 0, courses: 0, chapters: 0, sentences: 0 });

onMounted(async () => {
  loading.value = true;
  try {
    const [users, courses, chapters, sentences] = await Promise.all([
      userApi.list(),
      courseApi.list(),
      chapterApi.list(),
      sentenceApi.list(),
    ]);
    stats.value = {
      users: users.length,
      courses: courses.length,
      chapters: chapters.length,
      sentences: sentences.length,
    };
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="dashboard" v-loading="loading">
    <article class="metric-card">
      <h3>用户总数</h3>
      <strong>{{ stats.users }}</strong>
    </article>
    <article class="metric-card">
      <h3>课程总数</h3>
      <strong>{{ stats.courses }}</strong>
    </article>
    <article class="metric-card">
      <h3>章节总数</h3>
      <strong>{{ stats.chapters }}</strong>
    </article>
    <article class="metric-card">
      <h3>句子总数</h3>
      <strong>{{ stats.sentences }}</strong>
    </article>
  </div>
</template>
