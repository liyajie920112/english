<script setup lang="ts">
import { Icon } from '@iconify/vue';
import type { ReviewCourseCard } from '../../composables/useReviewBook';

defineProps<{
  cards: ReviewCourseCard[];
  selectedCourse: string;
}>();

defineEmits<{
  select: [courseKey: string];
}>();
</script>

<template>
  <section class="review-course-section">
    <div class="review-section-heading">
      <h2>按课程查看</h2>
      <span>选择课程后，分类和搜索会继续生效</span>
    </div>
    <div class="review-course-strip">
      <button
        v-for="card in cards"
        :key="card.key"
        type="button"
        class="course-filter-card"
        :class="{ 'is-active': selectedCourse === card.key }"
        @click="$emit('select', card.key)"
      >
        <div class="course-filter-card__top">
          <span class="course-filter-card__icon">
            <Icon :icon="card.icon" />
          </span>
          <span v-if="card.dueCount" class="review-due-badge">
            {{ card.dueCount }} 待复习
          </span>
        </div>
        <strong>{{ card.title }}</strong>
        <span>{{ card.count }} 条复习记录</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.review-course-section {
  min-width: 0;
}

.review-section-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 11px;
}

.review-section-heading h2 {
  margin: 0;
  color: var(--color-base-content);
  font-size: 17px;
  font-weight: 900;
}

.review-section-heading span {
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
  font-size: 12px;
}

.review-course-strip {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding: 2px 2px 8px;
  scrollbar-width: thin;
}

.course-filter-card {
  flex: 0 0 180px;
  min-width: 0;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 9%, transparent);
  border-radius: 14px;
  background: var(--color-base-100);
  padding: 14px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease, transform 0.16s ease;
}

.course-filter-card:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--color-primary) 28%, transparent);
}

.course-filter-card.is-active {
  border-color: color-mix(in srgb, var(--color-primary) 48%, transparent);
  background: color-mix(in srgb, var(--color-primary) 6%, var(--color-base-100));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 7%, transparent);
}

.course-filter-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.course-filter-card__icon {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 10px;
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  font-size: 18px;
}

.course-filter-card.is-active .course-filter-card__icon {
  color: var(--color-primary-content);
  background: var(--color-primary);
}

.review-due-badge {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  border: 1px solid color-mix(in srgb, var(--color-warning) 32%, transparent);
  border-radius: 999px;
  padding: 3px 8px;
  color: color-mix(in srgb, var(--color-warning) 72%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-warning) 12%, var(--color-base-100));
  font-size: 11px;
  font-weight: 850;
  line-height: 1;
  white-space: nowrap;
}

.course-filter-card > strong {
  display: block;
  overflow: hidden;
  margin-top: 12px;
  color: var(--color-base-content);
  font-size: 13px;
  font-weight: 900;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.course-filter-card > span {
  display: block;
  margin-top: 5px;
  color: color-mix(in srgb, var(--color-base-content) 43%, transparent);
  font-size: 11px;
}
</style>
