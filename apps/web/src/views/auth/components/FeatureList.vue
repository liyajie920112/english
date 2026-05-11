<script setup lang="ts">
import { Icon } from '@iconify/vue';

const features = [
  {
    icon: 'solar:book-2-linear',
    title: '科学课程体系',
    desc: '系统学习，高效提升',
  },
  {
    icon: 'solar:cup-star-linear',
    title: '专业学习内容',
    desc: '听说读写，全面覆盖',
  },
  {
    icon: 'solar:chart-2-linear',
    title: '个性化学习',
    desc: '因材施教，进步看得见',
  },
];
</script>

<template>
  <section class="feature-list" aria-label="小鸟英语功能说明">
    <article v-for="feature in features" :key="feature.title" class="feature-item">
      <Icon class="feature-icon" :icon="feature.icon" />
      <div>
        <h3>{{ feature.title }}</h3>
        <p>{{ feature.desc }}</p>
      </div>
    </article>
  </section>
</template>

<style scoped>
.feature-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: center;
  gap: 80px;
}

.feature-item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  color: #0a3158;
}

.feature-icon {
  width: 46px;
  height: 46px;
  color: #005bab;
}

.feature-item h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.1;
}

.feature-item p {
  margin: 8px 0 0;
  color: #677b8d;
  font-size: 15px;
  font-weight: 500;
}

@media (max-width: 1023px) {
  .feature-list {
    grid-template-columns: 1fr;
    gap: 20px;
  }
}
</style>
