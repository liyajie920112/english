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
  <section class="flex flex-wrap gap-4">
    <button
      v-for="card in cards"
      :key="card.key"
      type="button"
      class="course-card group relative w-[176px] overflow-hidden rounded-[12px] border px-0 text-left transition hover:-translate-y-0.5 hover:shadow-[0_16px_28px_rgba(59,91,219,0.1)]"
      :class="selectedCourse === card.key ? 'border-primary/70 shadow-[0_18px_36px_rgba(59,91,219,0.18)]' : 'border-slate-200/80 shadow-[0_12px_28px_rgba(25,38,69,0.08)]'"
      @click="$emit('select', card.key)"
    >
      <div class="course-cover">
        <img v-if="card.coverUrl" :src="card.coverUrl" :alt="card.title" class="h-full w-full object-cover" />
        <div v-else class="course-cover-fallback">
          <Icon :icon="card.icon" class="text-[2.9rem] text-white" />
        </div>
      </div>
      <div class="space-y-2 px-4 py-3.5">
        <div class="min-h-[54px]">
          <p class="line-clamp-2 text-[12px] font-bold leading-5 text-slate-800">{{ card.title }}</p>
          <p class="mt-1 line-clamp-2 text-[11px] leading-4.5 text-slate-500">{{ card.subtitle }}</p>
        </div>
        <div class="flex items-center justify-between text-[11px] text-slate-500">
          <span class="inline-flex items-center gap-2">
            <Icon icon="solar:notebook-outline" class="text-[14px]" />
            {{ card.count }}条
          </span>
          <span class="inline-flex items-center gap-2 font-semibold text-amber-500">
            <Icon icon="solar:refresh-circle-linear" class="text-[14px]" />
            {{ card.dueCount }}待复习
          </span>
        </div>
      </div>
    </button>
  </section>
</template>

<style scoped>
.course-cover {
  height: 94px;
  overflow: hidden;
  background: linear-gradient(135deg, #3d63ec 0%, #2f52db 100%);
}

.course-cover-fallback {
  display: grid;
  height: 100%;
  place-items: center;
  background: linear-gradient(135deg, #3d63ec 0%, #2f52db 100%);
}
</style>
