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
  <section class="rounded-[18px] border border-white/65 bg-white/72 px-4 py-3.5 shadow-[0_16px_36px_rgba(27,40,78,0.08)] backdrop-blur-xl lg:px-5">
    <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-for="option in props.categoryOptions"
          :key="option.key"
          type="button"
          class="rounded-lg px-4 py-2 text-[15px] font-semibold transition"
          :class="props.selectedCategory === option.key ? 'bg-primary/10 text-primary shadow-[inset_0_0_0_1px_rgba(59,91,219,0.16)]' : 'text-slate-500 hover:bg-slate-100/80'"
          @click="emit('selectCategory', option.key)"
        >
          {{ option.label }}
        </button>
        <button
          v-if="smartReviewMode"
          type="button"
          class="ml-2 inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          @click="emit('exitSmartReview')"
        >
          <Icon icon="solar:restart-bold" />
          查看全部
        </button>
      </div>

      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        <span class="text-[15px] text-slate-500">
          共<span class="mx-1 font-semibold text-slate-900">{{ visibleCount }}</span>条记录
        </span>
        <label class="flex h-[42px] items-center gap-3 rounded-xl bg-slate-50 px-4 text-slate-400 shadow-[inset_0_0_0_1px_rgba(148,163,184,0.12)]">
          <Icon icon="solar:magnifer-linear" class="text-lg" />
          <input
            :value="props.searchKeyword"
            type="search"
            class="w-[190px] bg-transparent text-[13px] text-slate-700 outline-none placeholder:text-slate-400"
            placeholder="搜索题目"
            @input="handleSearchInput"
          />
        </label>
      </div>
    </div>

    <div class="mt-3 flex flex-wrap items-center gap-2.5 text-[13px] text-slate-500">
      <span class="rounded-full bg-slate-100 px-3 py-1.5">当前分类：{{ props.selectedCategoryLabel }}</span>
      <span class="rounded-full bg-slate-100 px-3 py-1.5">当前课程：{{ props.currentCourseLabel }}</span>
      <span v-if="props.smartReviewMode" class="rounded-full bg-amber-50 px-3 py-1.5 text-amber-600">智能复习模式</span>
    </div>
  </section>
</template>
