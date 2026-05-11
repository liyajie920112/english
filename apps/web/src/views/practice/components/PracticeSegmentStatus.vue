<template>
  <div v-if="visible" class="mx-3 mb-1.5 flex items-center justify-center gap-2 md:mx-5">
    <span class="seg-progress-tag">分段练习</span>
    <span class="seg-progress-text">{{ current }}/{{ total }}</span>
    <button v-if="canSkip" type="button" class="seg-skip-btn" @click="$emit('skip')">
      <span>跳过</span>
      <Icon icon="mdi:arrow-right-left" class="seg-skip-icon" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { Icon } from '@iconify/vue';

defineProps<{
  visible: boolean;
  current: number;
  total: number;
  canSkip: boolean;
}>();

defineEmits<{ (e: 'skip'): void }>();
</script>

<style scoped>
.seg-progress-tag {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 18%, transparent);
  padding: 3px 10px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
  color: color-mix(in srgb, var(--color-primary) 82%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-base-100));
}

.seg-progress-text {
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
}

.seg-skip-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 20%, transparent);
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
  background: transparent;
  cursor: pointer;
  transition: all 0.16s ease;
}

.seg-skip-btn:hover {
  color: var(--color-primary);
  border-color: color-mix(in srgb, var(--color-primary) 42%, transparent);
  background: color-mix(in srgb, var(--color-primary) 6%, transparent);
}

.seg-skip-icon {
  font-size: 12px;
}
</style>
