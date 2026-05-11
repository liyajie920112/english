<template>
  <footer class="mt-3 px-3 pb-3 md:mt-4 md:px-5 md:pb-4">
    <div class="mx-auto flex max-w-6xl flex-wrap justify-center gap-2.5 md:gap-3">
      <button
        v-if="showPrev"
        type="button"
        class="btn btn-ghost h-10 w-10 min-h-0 rounded-lg border border-base-300/70 bg-base-100 p-0 text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
        title="上一句 (Shift + ←)"
        @click="$emit('prev')"
      >
        <Icon icon="solar:alt-arrow-left-linear" class="text-base text-base-content/66" />
      </button>

      <button
        type="button"
        class="btn btn-ghost h-10 min-h-0 gap-1.5 rounded-lg border border-base-300/70 bg-base-100 px-3 py-0 normal-case text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
        @click="$emit('replay')"
      >
        <span class="flex items-center gap-0.5">
          <span class="badge badge-ghost badge-sm font-mono">Ctrl</span>
          <span class="badge badge-ghost badge-sm font-mono">'</span>
        </span>
        <span class="font-medium">播放发音</span>
      </button>

      <button
        v-if="showToggleAnswer"
        type="button"
        data-answer-preview-toggle="true"
        class="btn btn-ghost h-10 min-h-0 gap-1.5 rounded-lg border border-base-300/70 bg-base-100 px-3 py-0 normal-case text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
        @click="$emit('toggle-answer')"
      >
        <span class="flex items-center gap-0.5">
          <span class="badge badge-ghost badge-sm font-mono">Ctrl</span>
          <span class="badge badge-ghost badge-sm font-mono">;</span>
        </span>
        <span class="font-medium">{{ answerVisible ? '隐藏答案' : '显示答案' }}</span>
      </button>

      <button
        v-if="showSubmit"
        type="button"
        class="btn btn-ghost h-10 min-h-0 gap-1.5 rounded-lg border border-base-300/70 bg-base-100 px-3 py-0 normal-case text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
        @click="$emit('submit')"
      >
        <span class="badge badge-ghost badge-sm font-mono">Enter</span>
        <span class="font-medium">提交</span>
      </button>

      <button
        v-if="showNext"
        type="button"
        class="btn btn-ghost h-10 w-10 min-h-0 rounded-lg border border-base-300/70 bg-base-100 p-0 text-sm shadow-none transition-all hover:border-primary/60 hover:bg-primary/8 hover:text-primary"
        title="下一句 (Shift + →)"
        @click="$emit('next')"
      >
        <Icon icon="solar:alt-arrow-right-linear" class="text-base text-base-content/66" />
      </button>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { Icon } from '@iconify/vue';

defineProps<{
  showPrev: boolean;
  showNext: boolean;
  showToggleAnswer: boolean;
  showSubmit: boolean;
  answerVisible: boolean;
}>();

defineEmits<{
  (e: 'prev'): void;
  (e: 'next'): void;
  (e: 'replay'): void;
  (e: 'toggle-answer'): void;
  (e: 'submit'): void;
}>();
</script>
