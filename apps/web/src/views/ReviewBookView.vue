<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import WebShell from '../components/WebShell.vue';
import { getReviewBook } from '../api/content';
import type { ReviewBookItem } from '../api/types';

const loading = ref(true);
const items = ref<ReviewBookItem[]>([]);
const errorMessage = ref('');

onMounted(async () => {
  loading.value = true;
  errorMessage.value = '';
  try {
    items.value = await getReviewBook();
  } catch (error: any) {
    errorMessage.value = error?.response?.data?.message || '复习本加载失败，请稍后重试';
  } finally {
    loading.value = false;
  }
});

const empty = computed(() => !loading.value && !errorMessage.value && items.value.length === 0);

function formatRecent(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '暂无记录';
  const diff = Date.now() - date.getTime();
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < hour) return `${Math.max(1, Math.floor(diff / minute))}分钟前`;
  if (diff < day) return `${Math.max(1, Math.floor(diff / hour))}小时前`;
  if (diff < 7 * day) return `${Math.max(1, Math.floor(diff / day))}天前`;
  return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}
</script>

<template>
  <WebShell active-menu="review">
    <div class="mx-auto flex w-full max-w-[1320px] flex-col gap-4">
      <section class="app-panel overflow-hidden p-5 lg:p-6">
        <div class="flex items-start justify-between gap-4">
          <div>
            <div class="badge badge-primary badge-outline rounded-full">Review Book</div>
            <h1 class="mt-4 text-4xl font-black tracking-tight md:text-5xl">复习本</h1>
            <p class="mt-3 max-w-3xl text-base leading-8 text-base-content/68">
              这里会收集达到你设定阈值的错误句子，便于后续集中回顾和针对性练习。
            </p>
          </div>
          <div class="rounded-[1.2rem] border border-base-300 bg-base-200/50 px-4 py-3 text-right">
            <p class="text-sm text-base-content/55">当前总数</p>
            <p class="mt-1 text-2xl font-black text-base-content">{{ items.length }}</p>
          </div>
        </div>
      </section>

      <section v-if="loading" class="app-panel flex min-h-[240px] items-center justify-center">
        <div class="inline-flex items-center gap-3 text-base-content/60">
          <span class="loading loading-dots loading-md text-primary"></span>
          <span class="text-sm font-medium">正在加载复习本...</span>
        </div>
      </section>

      <section v-else-if="errorMessage" class="app-panel p-5 lg:p-6">
        <div class="alert alert-error">
          <span>{{ errorMessage }}</span>
        </div>
      </section>

      <section v-else-if="empty" class="app-panel flex min-h-[240px] items-center justify-center p-5 lg:p-6">
        <div class="text-center">
          <p class="text-lg font-bold text-base-content">复习本还是空的</p>
          <p class="mt-2 text-sm leading-6 text-base-content/58">当练习错误次数达到你设置的阈值后，句子会自动记录到这里。</p>
        </div>
      </section>

      <section v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <article
          v-for="item in items"
          :key="item.sentencePublicId"
          class="app-panel overflow-hidden p-5 transition hover:border-primary/35 hover:bg-primary/5"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-xs uppercase tracking-[0.28em] text-base-content/40">{{ item.sentence.chapter.course.title }}</p>
              <p class="mt-2 text-sm font-semibold text-base-content/58">{{ item.sentence.chapter.title }}</p>
            </div>
            <span class="badge badge-primary border-none">错误 {{ item.wrongCount }} 次</span>
          </div>
          <p class="mt-5 text-[1.05rem] font-bold leading-7 text-base-content">{{ item.sentence.englishText }}</p>
          <p class="mt-3 text-sm leading-7 text-base-content/68">{{ item.sentence.chineseText || '暂无中文释义' }}</p>
          <div class="mt-5 flex items-center justify-between text-sm text-base-content/52">
            <span>最近记录</span>
            <span class="font-medium text-base-content/72">{{ formatRecent(item.updatedAt) }}</span>
          </div>
        </article>
      </section>
    </div>
  </WebShell>
</template>
