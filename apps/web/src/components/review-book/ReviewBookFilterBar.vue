<script setup lang="ts">
import { Icon } from '@iconify/vue';
import type { ReviewCategoryFilter } from '../../composables/useReviewBook';

const props = defineProps<{
  categoryOptions: Array<{ key: ReviewCategoryFilter; label: string }>;
  selectedCategory: ReviewCategoryFilter;
  selectedCategoryLabel: string;
  currentCourseLabel: string;
  visibleCount: number;
  smartReviewMode: boolean;
  searchKeyword: string;
}>();

const emit = defineEmits<{
  selectCategory: [category: ReviewCategoryFilter];
  exitSmartReview: [];
  'update:searchKeyword': [value: string];
}>();

function handleSearchInput(event: Event) {
  emit('update:searchKeyword', (event.target as HTMLInputElement).value);
}
</script>

<template>
  <section class="review-library-toolbar">
    <div class="review-library-toolbar__heading">
      <div>
        <h2>{{ smartReviewMode ? '今日复习清单' : '复习资料库' }}</h2>
        <p>{{ currentCourseLabel }} · {{ selectedCategoryLabel }} · {{ visibleCount }} 条记录</p>
      </div>
      <button
        v-if="smartReviewMode"
        type="button"
        class="btn btn-ghost btn-sm rounded-lg border border-base-300 normal-case shadow-none"
        @click="emit('exitSmartReview')"
      >
        <Icon icon="solar:restart-linear" />
        查看全部记录
      </button>
    </div>

    <div class="review-library-toolbar__controls">
      <div class="review-category-tabs" role="tablist" aria-label="复习记录分类">
        <button
          v-for="option in props.categoryOptions"
          :key="option.key"
          type="button"
          class="review-category-tab"
          :class="{ 'is-active': props.selectedCategory === option.key }"
          @click="emit('selectCategory', option.key)"
        >
          {{ option.key === 'wrong' ? '错词 / 错题' : option.label }}
        </button>
      </div>

      <label class="input input-bordered input-sm review-search">
        <Icon icon="solar:magnifer-linear" class="text-base-content/45" />
        <input
          :value="props.searchKeyword"
          type="search"
          placeholder="搜索单词或句子"
          @input="handleSearchInput"
        />
      </label>
    </div>
  </section>
</template>

<style scoped>
.review-library-toolbar {
  border-bottom: 1px solid color-mix(in srgb, var(--color-base-content) 10%, transparent);
  padding-bottom: 12px;
}

.review-library-toolbar__heading,
.review-library-toolbar__controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.review-library-toolbar__heading h2 {
  margin: 0;
  color: var(--color-base-content);
  font-size: 18px;
  font-weight: 900;
}

.review-library-toolbar__heading p {
  margin: 5px 0 0;
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
  font-size: 12px;
}

.review-library-toolbar__controls {
  margin-top: 14px;
}

.review-category-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.review-category-tab {
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  padding: 8px 12px;
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.review-category-tab:hover {
  border-color: color-mix(in srgb, var(--color-base-content) 9%, transparent);
  color: color-mix(in srgb, var(--color-base-content) 78%, transparent);
  background: color-mix(in srgb, var(--color-base-content) 5%, var(--color-base-100));
}

.review-category-tab.is-active {
  border-color: color-mix(in srgb, var(--color-primary) 28%, transparent);
  color: color-mix(in srgb, var(--color-primary) 76%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-primary) 12%, var(--color-base-100));
  font-weight: 900;
}

.review-search {
  width: 230px;
  min-height: 38px;
  border-radius: 10px;
  background: var(--color-base-100);
}

.review-search input {
  min-width: 0;
  font-size: 12px;
}

@media (max-width: 720px) {
  .review-library-toolbar__heading,
  .review-library-toolbar__controls {
    align-items: stretch;
    flex-direction: column;
  }

  .review-search {
    width: 100%;
  }
}
</style>
