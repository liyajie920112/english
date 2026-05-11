<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import WebShell from '../../components/WebShell.vue';
import { archiveReviewBookItem, getTodayReviewBook, submitReviewBookItem } from '../../api/content';
import type { ReviewSourceType, ReviewTaskItem, ReviewTodayResponse } from '../../api/types';

type SourceFilter = 'all' | ReviewSourceType;

const loading = ref(true);
const submittingId = ref<number | null>(null);
const archivingId = ref<number | null>(null);
const selectedFilter = ref<SourceFilter>('all');
const payload = ref<ReviewTodayResponse>({
  summary: { total: 0, dueCount: 0, doneCount: 0, remainingCount: 0, completionRate: 0, dailyLimit: 20 },
  items: [],
});
const errorMessage = ref('');

const sourceOptions: Array<{ key: SourceFilter; label: string }> = [
  { key: 'all', label: '全部来源' },
  { key: 'wrong_sentence', label: '错句' },
  { key: 'wrong_word', label: '错词' },
  { key: 'fav_sentence', label: '收藏句子' },
  { key: 'fav_word', label: '收藏单词' },
];

async function load() {
  loading.value = true;
  errorMessage.value = '';
  try {
    payload.value = await getTodayReviewBook(
      selectedFilter.value === 'all' ? undefined : { sourceType: selectedFilter.value as ReviewSourceType },
    );
  } catch (error: any) {
    errorMessage.value = error?.response?.data?.message || '复习计划加载失败，请稍后重试';
  } finally {
    loading.value = false;
  }
}

onMounted(load);

const items = computed(() => payload.value.items);
const summary = computed(() => payload.value.summary);
const empty = computed(() => !loading.value && !errorMessage.value && items.value.length === 0);

function sourceLabel(item: ReviewTaskItem) {
  const map: Record<string, string> = {
    wrong_sentence: '错句',
    wrong_word: '错词',
    fav_sentence: '收藏句子',
    fav_word: '收藏单词',
  };
  return map[item.sourceType] || item.sourceType;
}

function itemTypeLabel(item: ReviewTaskItem) {
  return item.itemType === 'sentence' ? '句子' : '单词';
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function submit(item: ReviewTaskItem, result: 'pass' | 'fail') {
  submittingId.value = item.id;
  try {
    await submitReviewBookItem(item.id, result);
    await load();
  } catch (error: any) {
    errorMessage.value = error?.response?.data?.message || '提交复习结果失败';
  } finally {
    submittingId.value = null;
  }
}

async function archive(item: ReviewTaskItem) {
  archivingId.value = item.id;
  try {
    await archiveReviewBookItem(item.id);
    await load();
  } catch (error: any) {
    errorMessage.value = error?.response?.data?.message || '移除复习项失败';
  } finally {
    archivingId.value = null;
  }
}
</script>

<template>
  <WebShell active-menu="review">
    <div class="mx-auto flex w-full max-w-[1440px] flex-col gap-4">
      <section class="app-panel p-5 lg:p-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p class="text-xs font-semibold uppercase tracking-[0.24em] text-base-content/45">Review Plan</p>
            <h1 class="mt-3 text-[1.8rem] font-bold tracking-[-0.02em] text-base-content">复习计划</h1>
            <p class="mt-2 text-sm text-base-content/65">基于艾宾浩斯记忆曲线自动安排今日任务，优先推进“该复习”的内容。</p>
          </div>
          <div class="inline-flex items-center rounded-xl bg-base-200/70 px-3 py-2 text-sm font-medium text-base-content/72">
            今日上限 {{ summary.dailyLimit }} 条
          </div>
        </div>

        <div class="mt-5 grid gap-3 md:grid-cols-4">
          <div class="rounded-xl bg-base-200/65 px-4 py-3">
            <p class="text-xs text-base-content/60">今日总任务</p>
            <p class="mt-1 text-2xl font-semibold">{{ summary.total }}</p>
          </div>
          <div class="rounded-xl bg-base-200/65 px-4 py-3">
            <p class="text-xs text-base-content/60">已完成</p>
            <p class="mt-1 text-2xl font-semibold text-success">{{ summary.doneCount }}</p>
          </div>
          <div class="rounded-xl bg-base-200/65 px-4 py-3">
            <p class="text-xs text-base-content/60">剩余</p>
            <p class="mt-1 text-2xl font-semibold text-warning">{{ summary.remainingCount }}</p>
          </div>
          <div class="rounded-xl bg-base-200/65 px-4 py-3">
            <p class="text-xs text-base-content/60">完成率</p>
            <p class="mt-1 text-2xl font-semibold text-primary">{{ summary.completionRate }}%</p>
          </div>
        </div>
      </section>

      <section class="app-panel p-4 lg:p-5">
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="option in sourceOptions"
            :key="option.key"
            type="button"
            class="btn btn-sm rounded-lg"
            :class="selectedFilter === option.key ? 'btn-primary text-white' : 'btn-ghost border border-base-300/80'"
            @click="selectedFilter = option.key; load()"
          >
            {{ option.label }}
          </button>
        </div>
      </section>

      <section v-if="loading" class="app-panel flex min-h-[220px] items-center justify-center">
        <span class="loading loading-dots loading-md text-primary"></span>
      </section>

      <section v-else-if="errorMessage" class="app-panel p-5">
        <div class="alert alert-error"><span>{{ errorMessage }}</span></div>
      </section>

      <section v-else-if="empty" class="app-panel flex min-h-[220px] items-center justify-center p-5">
        <div class="text-center">
          <p class="text-lg font-semibold">今天的复习任务已清空</p>
          <p class="mt-2 text-sm text-base-content/60">继续练习新句子后，会自动补充到后续复习计划。</p>
        </div>
      </section>

      <section v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <article v-for="item in items" :key="item.id" class="app-panel flex flex-col gap-3 p-5">
          <div class="flex items-start justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="badge badge-outline">{{ itemTypeLabel(item) }}</span>
              <span class="badge badge-primary/10 border-none bg-primary/12 text-primary">{{ sourceLabel(item) }}</span>
            </div>
            <span class="text-xs text-base-content/55">阶段：{{ item.memoryStageLabel }}</span>
          </div>

          <p class="text-lg font-semibold leading-7 text-base-content">{{ item.targetText }}</p>
          <p class="text-sm leading-6 text-base-content/68">{{ item.targetMeaning || item.sentence?.chineseText || '暂无释义' }}</p>

          <div v-if="item.sentence" class="rounded-lg bg-base-200/60 px-3 py-2 text-xs text-base-content/68">
            {{ item.sentence.chapter.course.title }} · {{ item.sentence.chapter.title }}
          </div>

          <div class="mt-1 text-xs text-base-content/58">
            下次复习：{{ formatDateTime(item.nextReviewAt) }}
          </div>

          <div class="mt-2 flex items-center gap-2">
            <button type="button" class="btn btn-sm btn-success flex-1 text-white" :disabled="submittingId === item.id" @click="submit(item, 'pass')">
              我记住了
            </button>
            <button type="button" class="btn btn-sm btn-warning flex-1 text-white" :disabled="submittingId === item.id" @click="submit(item, 'fail')">
              还不会
            </button>
            <button type="button" class="btn btn-sm btn-ghost" :disabled="archivingId === item.id" @click="archive(item)">
              移除
            </button>
          </div>
        </article>
      </section>
    </div>
  </WebShell>
</template>
