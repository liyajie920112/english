<script setup lang="ts">
import { Icon } from '@iconify/vue';
import type { ReviewSourceBarSegment } from '../../composables/useReviewBook';

defineProps<{
  totalRecordCount: number;
  todayDoneCount: number;
  todayDueCount: number;
  tomorrowCount: number;
  completionRate: number;
  smartReviewBadgeCount: number;
  sourceSegments: ReviewSourceBarSegment[];
  clearing: boolean;
  canClear: boolean;
}>();

defineEmits<{
  start: [];
  clear: [];
}>();
</script>

<template>
  <section class="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
    <article class="summary-primary rounded-[20px] p-5 text-white shadow-[0_16px_34px_rgba(21,33,62,0.16)]">
      <div class="flex items-start justify-between gap-4">
        <div class="flex items-center gap-3">
          <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white/85">
            <Icon icon="solar:notebook-bookmark-bold-duotone" class="text-[1.1rem]" />
          </div>
          <div>
            <p class="text-[1.05rem] font-bold tracking-[0.01em]">错题本</p>
            <span class="mt-1.5 inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-400/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              今日 +{{ todayDoneCount }}
            </span>
          </div>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl border border-white/8 bg-white/6 px-3 py-1.5 text-[12px] font-medium text-white/72 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
          :disabled="clearing || !canClear"
          @click="$emit('clear')"
        >
          <Icon icon="solar:trash-bin-trash-linear" class="text-base" />
          清空
        </button>
      </div>

      <div class="mt-6 text-center">
        <p class="text-[3.1rem] font-black leading-none text-sky-400">{{ totalRecordCount }}</p>
        <p class="mt-2 text-[14px] font-medium text-white/60">当前收录总数</p>
      </div>

      <button
        type="button"
        class="start-button mt-6 flex h-[44px] w-full items-center justify-center gap-2.5 rounded-[10px] px-4 text-[15px] font-bold text-white"
        :class="{ 'cursor-not-allowed opacity-55': !smartReviewBadgeCount }"
        :disabled="!smartReviewBadgeCount"
        @click="$emit('start')"
      >
        <span class="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
          <Icon icon="solar:play-bold" class="text-lg" />
        </span>
        开始智能复习
        <span class="ml-1 inline-flex min-w-[24px] items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[12px] font-bold">
          {{ smartReviewBadgeCount }}
        </span>
      </button>

      <p class="mt-4 flex items-center gap-2 text-[12px] text-white/42">
        <Icon icon="solar:lightbulb-bolt-linear" class="text-[15px] text-amber-300" />
        复习计划根据遗忘曲线自动安排，优先推进今天该复习的内容
      </p>
    </article>

    <article class="summary-panel rounded-[20px] p-5 shadow-[0_16px_34px_rgba(21,33,62,0.12)]">
      <div class="grid gap-5 xl:grid-cols-[1.05fr_1fr_1.35fr]">
        <section class="summary-block">
          <div class="summary-title">
            <Icon icon="solar:calendar-mark-bold-duotone" class="text-sky-400" />
            <span>今日需复习</span>
          </div>
          <div class="mt-3 flex items-end gap-2">
            <span class="text-[2.35rem] font-black leading-none text-amber-400">{{ todayDueCount }}</span>
            <span class="mb-0.5 text-[14px] font-semibold text-white/72">词条</span>
          </div>
          <p class="mt-3 text-[14px] text-white/45">明日：{{ tomorrowCount }}</p>
        </section>

        <section class="summary-block">
          <div class="summary-title">
            <Icon icon="solar:verified-check-bold-duotone" class="text-emerald-400" />
            <span>已掌握</span>
          </div>
          <div class="mt-3 text-[2.35rem] font-black leading-none text-white">{{ todayDoneCount }}</div>
          <p class="mt-3 text-[14px] text-white/45">掌握率：{{ completionRate }}%</p>
        </section>

        <section class="summary-distribution">
          <div class="grid grid-cols-3 gap-3.5 text-center">
            <div v-for="item in sourceSegments" :key="item.key">
              <p class="text-[1.85rem] font-black leading-none text-white">{{ item.count }}</p>
              <p class="mt-2.5 inline-flex items-center gap-2 text-[13px] text-white/55">
                <span class="h-2 w-2 rounded-full" :style="{ backgroundColor: item.color }"></span>
                {{ item.label }}
              </p>
            </div>
          </div>
          <div class="mt-6 h-2 overflow-hidden rounded-full bg-white/8">
            <div class="flex h-full w-full">
              <div
                v-for="item in sourceSegments"
                :key="item.key"
                class="h-full"
                :style="{ width: item.width, backgroundColor: item.color }"
              ></div>
            </div>
          </div>
        </section>
      </div>
    </article>
  </section>
</template>

<style scoped>
.summary-primary {
  background: linear-gradient(180deg, #26324a 0%, #202c41 100%);
}

.summary-panel {
  background: linear-gradient(180deg, #243046 0%, #222e43 100%);
  color: #fff;
}

.summary-block {
  min-height: 150px;
}

.summary-title {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 1.05rem;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.78);
}

.summary-distribution {
  border-left: 1px solid rgba(255, 255, 255, 0.1);
  padding-left: 28px;
}

.start-button {
  background: linear-gradient(90deg, #5b4ff4 0%, #3a7df2 100%);
  box-shadow: 0 12px 26px rgba(69, 109, 243, 0.28);
}

@media (max-width: 1279px) {
  .summary-distribution {
    border-left: 0;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    padding-left: 0;
    padding-top: 22px;
  }
}
</style>
