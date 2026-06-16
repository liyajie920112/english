<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { formatReviewDateTime, itemAccentClass, itemTagClass, type ReviewDisplayItem } from '../../composables/useReviewBook';

defineProps<{
  records: ReviewDisplayItem[];
  loading: boolean;
  errorMessage: string;
  empty: boolean;
  submittingId: number | null;
  archivingId: number | null;
}>();

defineEmits<{
  openDetail: [item: ReviewDisplayItem];
  submit: [item: ReviewDisplayItem, result: 'pass' | 'fail'];
  archive: [item: ReviewDisplayItem];
}>();
</script>

<template>
  <section class="space-y-4">
    <div
      v-if="loading"
      class="flex min-h-[260px] items-center justify-center rounded-[20px] border border-white/65 bg-white/72 shadow-[0_16px_36px_rgba(27,40,78,0.08)]"
    >
      <span class="loading loading-dots loading-lg text-primary"></span>
    </div>

    <div v-else-if="errorMessage" class="rounded-[20px] border border-rose-100 bg-white/88 p-5 shadow-[0_16px_36px_rgba(27,40,78,0.08)]">
      <div class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-rose-600">{{ errorMessage }}</div>
    </div>

    <div v-else-if="empty" class="rounded-[20px] border border-white/65 bg-white/80 px-6 py-14 text-center shadow-[0_16px_36px_rgba(27,40,78,0.08)]">
      <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-100 text-slate-400">
        <Icon icon="solar:notebook-bookmark-bold-duotone" class="text-[2rem]" />
      </div>
      <h2 class="mt-6 text-2xl font-bold text-slate-800">当前筛选下还没有复习记录</h2>
      <p class="mt-3 text-base leading-7 text-slate-500">继续练习、收藏句子或切换筛选条件后，这里会显示对应的复习内容。</p>
    </div>

    <template v-else>
      <article
        v-for="item in records"
        :key="item.id"
        class="overflow-hidden rounded-[16px] border border-white/70 bg-white/92 shadow-[0_14px_32px_rgba(27,40,78,0.08)] transition hover:shadow-[0_18px_38px_rgba(27,40,78,0.1)]"
      >
        <div class="h-1 w-full bg-gradient-to-r" :class="itemAccentClass(item)"></div>
        <div class="px-5 py-3.5 lg:px-5 lg:py-4">
          <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-3">
                <span class="rounded-xl border px-3 py-1.5 text-[13px] font-semibold" :class="itemTagClass(item)">
                  {{ item.sourceLabel }}
                </span>
                <span v-if="item.dueToday" class="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-amber-600">
                  今日待复习
                </span>
                <span
                  v-if="item.sourceType === 'fav_sentence' || item.sourceType === 'fav_word'"
                  class="inline-flex items-center gap-1 rounded-full bg-yellow-50 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-yellow-600"
                >
                  <Icon icon="solar:star-bold" />
                  已收藏
                </span>
              </div>

              <template v-if="item.itemType === 'word'">
                <div class="mt-4 flex flex-wrap gap-2.5">
                  <span class="review-word-chip">{{ item.targetText }}</span>
                  <span v-if="item.targetMeaning" class="rounded-2xl bg-slate-100 px-3 py-1 text-[13px] text-slate-500">{{ item.targetMeaning }}</span>
                </div>
                <p v-if="item.sentence?.englishText" class="mt-3 text-[14px] italic leading-6 text-slate-700">
                  {{ item.sentence.englishText }}
                </p>
              </template>
              <template v-else>
                <h3 class="mt-3 text-[15px] font-bold tracking-[-0.01em] text-slate-900">{{ item.targetText }}</h3>
                <p class="mt-1.5 text-[13px] leading-6 text-slate-500">{{ item.targetMeaning || item.sentence?.chineseText || '暂无释义' }}</p>
              </template>

              <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-slate-400">
                <span class="inline-flex items-center gap-2">
                  <Icon icon="solar:book-outline" class="text-[14px]" />
                  {{ item.courseTitle }}
                </span>
                <span class="inline-flex items-center gap-2">
                  <Icon icon="solar:sidebar-minimalistic-outline" class="text-[14px]" />
                  {{ item.chapterTitle }}
                </span>
                <span class="inline-flex items-center gap-2">
                  <Icon icon="solar:calendar-linear" class="text-[14px]" />
                  {{ formatReviewDateTime(item.updatedAt) }}
                </span>
              </div>
            </div>

            <div class="flex items-center gap-2.5 lg:pt-1">
              <button
                type="button"
                class="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-[12px] font-semibold text-slate-500 transition hover:border-slate-300 hover:text-slate-700"
                @click="$emit('openDetail', item)"
              >
                <span class="inline-flex items-center gap-2">
                  <Icon icon="solar:document-text-linear" class="text-[15px]" />
                  详情
                </span>
              </button>
              <button
                type="button"
                class="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 transition hover:border-rose-200 hover:text-rose-500"
                :disabled="archivingId === item.id"
                @click="$emit('archive', item)"
              >
                <Icon icon="solar:trash-bin-trash-linear" class="text-lg" />
              </button>
            </div>
          </div>
        </div>
      </article>
    </template>
  </section>
</template>

<style scoped>
.review-word-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 14px;
  background: linear-gradient(180deg, #eef4ff 0%, #dce8ff 100%);
  padding: 8px 14px;
  font-size: 1.58rem;
  font-weight: 800;
  line-height: 1;
  color: #2f55ca;
  box-shadow: 0 8px 18px rgba(87, 131, 255, 0.18);
}
</style>
