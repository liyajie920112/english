<script setup lang="ts">
import { Icon } from '@iconify/vue';
import type { Course } from '../../../api/types';

defineProps<{
  courses: Course[];
}>();

defineEmits<{
  selectCourse: [publicId: string];
  viewAll: [];
}>();
</script>

<template>
  <section class="course-strip" aria-labelledby="course-strip-title">
    <header class="course-strip__header">
      <div>
        <span>继续学习</span>
        <h2 id="course-strip-title">从真实课程里练更多句子</h2>
      </div>
      <button type="button" @click="$emit('viewAll')">
        查看全部课程
        <Icon icon="solar:arrow-right-linear" />
      </button>
    </header>

    <div v-if="courses.length" class="course-strip__list">
      <button
        v-for="course in courses"
        :key="course.publicId"
        type="button"
        class="course-strip__course"
        @click="$emit('selectCourse', course.publicId)"
      >
        <figure>
          <img v-if="course.coverUrl" :src="course.coverUrl" :alt="course.title" />
          <div v-else class="course-strip__fallback">
            <Icon icon="solar:book-2-line-duotone" />
            <span>小鸟英语</span>
          </div>
        </figure>
        <div>
          <h3>{{ course.title }}</h3>
          <p>{{ course.description || '按章节完成整句听写与逐词练习。' }}</p>
          <span>登录后开始学习 <Icon icon="solar:arrow-right-up-linear" /></span>
        </div>
      </button>
    </div>

    <div v-else class="course-strip__empty">
      <Icon icon="solar:book-2-line-duotone" />
      <p>课程正在加载，先完成上面的听写体验吧。</p>
    </div>
  </section>
</template>

<style scoped>
.course-strip {
  width: min(1100px, calc(100% - 64px));
  margin: 0 auto;
  padding: 20px 0 96px;
}

.course-strip__header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 28px;
}

.course-strip__header span {
  color: #126fe4;
  font-size: 13px;
  font-weight: 850;
}

.course-strip__header h2 {
  margin: 8px 0 0;
  color: #0b1f42;
  font-size: clamp(28px, 3.5vw, 40px);
  font-weight: 900;
  letter-spacing: -0.055em;
}

.course-strip__header button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  color: #126fe4;
  font-size: 14px;
  font-weight: 800;
  white-space: nowrap;
}

.course-strip__list {
  display: grid;
  margin-top: 34px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}

.course-strip__course {
  display: grid;
  overflow: hidden;
  border: 1px solid #dce7f5;
  border-radius: 16px;
  background: #fff;
  padding: 0;
  text-align: left;
  transition:
    border-color 180ms ease,
    transform 180ms ease;
}

.course-strip__course:hover {
  border-color: #94bdf0;
  transform: translateY(-3px);
}

.course-strip__course figure {
  aspect-ratio: 16 / 9;
  margin: 0;
  overflow: hidden;
  background: #edf5ff;
}

.course-strip__course figure img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.course-strip__fallback {
  display: grid;
  height: 100%;
  place-items: center;
  align-content: center;
  gap: 8px;
  color: #3c73b7;
}

.course-strip__fallback svg {
  width: 42px;
  height: 42px;
}

.course-strip__course > div {
  padding: 20px;
}

.course-strip__course h3 {
  margin: 0;
  color: #122b50;
  font-size: 18px;
  font-weight: 850;
}

.course-strip__course p {
  display: -webkit-box;
  min-height: 48px;
  margin: 9px 0 16px;
  overflow: hidden;
  color: #708199;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.7;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.course-strip__course > div > span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #126fe4;
  font-size: 13px;
  font-weight: 800;
}

.course-strip__empty {
  display: grid;
  min-height: 190px;
  margin-top: 34px;
  place-items: center;
  align-content: center;
  gap: 12px;
  border: 1px dashed #bed1e9;
  color: #71849e;
}

.course-strip__empty svg {
  width: 38px;
  height: 38px;
  color: #126fe4;
}

.course-strip__empty p {
  margin: 0;
}

@media (max-width: 760px) {
  .course-strip {
    width: min(100% - 28px, 560px);
    padding-bottom: 72px;
  }

  .course-strip__header {
    align-items: flex-start;
    flex-direction: column;
  }

  .course-strip__list {
    grid-template-columns: 1fr;
  }
}
</style>
