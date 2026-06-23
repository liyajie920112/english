<script setup lang="ts">
import { computed } from 'vue';
import { Icon } from '@iconify/vue';

const props = defineProps<{
  page: number;
  totalPages: number;
}>();

const emit = defineEmits<{
  change: [page: number];
}>();

const pageItems = computed(() => {
  const visibleCount = 7;
  if (props.totalPages <= visibleCount) {
    return Array.from({ length: props.totalPages }, (_, index) => index + 1);
  }
  const start = Math.max(1, Math.min(props.page - 3, props.totalPages - visibleCount + 1));
  return Array.from({ length: visibleCount }, (_, index) => start + index);
});
</script>

<template>
  <nav v-if="totalPages > 1" class="review-pagination" aria-label="复习资料分页">
    <button type="button" class="review-page-button is-wide" :disabled="page <= 1" @click="emit('change', page - 1)">
      <Icon icon="solar:alt-arrow-left-linear" />
      上一页
    </button>
    <button
      v-for="item in pageItems"
      :key="item"
      type="button"
      class="review-page-button"
      :class="{ 'is-active': item === page }"
      :aria-current="item === page ? 'page' : undefined"
      @click="emit('change', item)"
    >
      {{ item }}
    </button>
    <button type="button" class="review-page-button is-wide" :disabled="page >= totalPages" @click="emit('change', page + 1)">
      下一页
      <Icon icon="solar:alt-arrow-right-linear" />
    </button>
  </nav>
</template>

<style scoped>
.review-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 7px;
  padding-top: 18px;
}

.review-page-button {
  display: inline-flex;
  width: 38px;
  height: 38px;
  align-items: center;
  justify-content: center;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 10%, transparent);
  border-radius: 10px;
  background: var(--color-base-100);
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease, color 0.16s ease;
}

.review-page-button.is-wide {
  width: auto;
  gap: 5px;
  padding-inline: 13px;
}

.review-page-button:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--color-primary) 28%, transparent);
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-base-100));
  color: var(--color-primary);
}

.review-page-button.is-active {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: var(--color-primary-content);
}

.review-page-button:disabled {
  cursor: not-allowed;
  opacity: 0.38;
}
</style>
