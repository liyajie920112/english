<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { courseIdParamSchema } from '@english/schemas';
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getCourse } from '../api/content';
import type { Course } from '../api/types';
import WebShell from '../components/WebShell.vue';

const route = useRoute();
const router = useRouter();
const course = ref<Course | null>(null);
const activeTab = ref<'outline' | 'reviews'>('outline');

const courseId = computed(() => {
  const parsed = courseIdParamSchema.safeParse({ courseId: route.params.courseId });
  return parsed.success ? parsed.data.courseId : 0;
});

onMounted(async () => {
  if (!courseId.value) return;
  course.value = await getCourse(courseId.value);
});

function startPractice(chapterId: number) {
  router.push({ name: 'practice', params: { chapterId }, query: { courseId: String(courseId.value) } });
}

function backToMarket() {
  if (window.history.length > 1) {
    router.back();
    return;
  }
  router.push({ name: 'plaza' });
}
</script>

<template>
  <WebShell active-menu="market">
    <div class="mx-auto flex w-full max-w-[1480px] flex-col gap-4">
      <header class="sticky top-3 z-20 flex items-center justify-between gap-3 border-b border-base-300/70 bg-base-200/88 px-2 py-2 backdrop-blur md:px-3">
        <div class="flex items-center gap-2 md:gap-3">
          <button type="button" class="btn btn-ghost btn-sm gap-1 rounded-full normal-case" @click="backToMarket">
            <Icon icon="solar:alt-arrow-left-linear" class="text-lg" />
            <span>返回</span>
          </button>
          <div class="flex items-center gap-2">
            <p class="text-lg font-black tracking-tight md:text-xl">课程详情</p>
            <span class="badge badge-outline rounded-full text-xs">{{ course?.chapters?.length || 0 }} 个章节</span>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-ghost btn-sm rounded-full">全部</button>
          <button type="button" class="btn btn-ghost btn-sm rounded-full">正序</button>
          <button type="button" class="btn btn-primary btn-sm rounded-full">
            <Icon icon="solar:share-linear" class="text-base" />
            <span>推荐好友</span>
          </button>
        </div>
      </header>

      <section class="px-2 py-1 md:px-3">
        <div class="grid gap-6 xl:grid-cols-[240px_minmax(0,1fr)_220px] xl:items-start">
          <div class="rounded-[1.35rem] bg-gradient-to-br from-primary/15 via-base-100 to-base-100 p-3">
            <div class="flex h-44 items-end rounded-[1.1rem] bg-gradient-to-br from-primary/30 via-base-100 to-secondary/70 p-4">
              <div>
                <p class="text-[11px] uppercase tracking-[0.28em] text-primary/80">Course Cover</p>
                <p class="mt-2 text-2xl font-black leading-tight text-base-content">{{ course?.title || '课程详情' }}</p>
              </div>
            </div>
          </div>

          <div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="badge badge-primary badge-outline rounded-full text-xs">精选</span>
              <span class="badge badge-success badge-outline rounded-full text-xs">可练习</span>
              <span class="badge badge-outline rounded-full text-xs">{{ course?.chapters?.length || 0 }} 个章节</span>
            </div>
            <h2 class="mt-3 text-2xl font-black tracking-tight md:text-3xl">{{ course?.title || '课程详情' }}</h2>
            <p class="mt-3 max-w-4xl text-sm leading-7 text-base-content/68 md:text-base">
              {{ course?.description || '按章节完成句子听写和发音训练。' }}
            </p>
            <div class="mt-5 grid gap-3 md:grid-cols-3">
              <div class="bg-base-100/55 p-3">
                <p class="text-xs text-base-content/55">学习进度</p>
                <progress class="progress progress-primary mt-3 h-2 w-full" :value="course?.chapters?.length ? 12 : 0" max="100"></progress>
                <p class="mt-2 text-xs leading-6 text-base-content/60">已准备好从第一章进入练习。</p>
              </div>
              <div class="bg-base-100/55 p-3">
                <p class="text-xs text-base-content/55">练习方式</p>
                <p class="mt-2 text-base font-bold">句子听写 + 发音回放</p>
              </div>
              <div class="bg-base-100/55 p-3">
                <p class="text-xs text-base-content/55">适合人群</p>
                <p class="mt-2 text-base font-bold">章节化循序练习</p>
              </div>
            </div>
          </div>

          <div class="bg-base-100/55 p-3">
            <p class="text-[11px] uppercase tracking-[0.3em] text-base-content/40">Continue</p>
            <p class="mt-2 text-lg font-black">进入本课练习</p>
            <p class="mt-2 text-sm leading-6 text-base-content/65">默认从第一章开始，也可以在下方章节卡片中选择任意章节进入。</p>
            <button
              v-if="course?.chapters?.length"
              type="button"
              class="btn btn-primary mt-4 w-full rounded-full"
              @click="startPractice(course.chapters[0].id)"
            >
              <Icon icon="solar:play-line-duotone" class="text-lg" />
              <span>开始练习</span>
            </button>
          </div>
        </div>
      </section>

      <section class="px-2 pb-4 pt-1 md:px-3">
        <div class="tabs tabs-boxed inline-flex rounded-full border border-base-300 bg-base-200/70 p-1">
          <button type="button" class="tab rounded-full px-5 text-sm" :class="{ 'tab-active !bg-primary !text-primary-content': activeTab === 'outline' }" @click="activeTab = 'outline'">大纲</button>
          <button type="button" class="tab rounded-full px-5 text-sm" :class="{ 'tab-active !bg-primary !text-primary-content': activeTab === 'reviews' }" @click="activeTab = 'reviews'">评价</button>
        </div>

        <div v-if="activeTab === 'outline'" class="mt-5 grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
          <article
            v-for="(chapter, idx) in course?.chapters || []"
            :key="chapter.id"
            class="rounded-[1.35rem] border border-base-300/70 bg-base-100/80 p-4 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg"
          >
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-[11px] uppercase tracking-[0.28em] text-base-content/40">Chapter {{ idx + 1 }}</p>
                <h3 class="mt-2 text-xl font-black leading-tight">{{ chapter.title }}</h3>
              </div>
              <div class="badge badge-outline rounded-full text-xs">#{{ idx + 1 }}</div>
            </div>
            <p class="mt-3 min-h-[3.5rem] text-sm leading-7 text-base-content/65">
              {{ chapter.description || '本章节包含多个句子练习。' }}
            </p>
            <div class="mt-3 flex flex-wrap gap-2">
              <span class="badge badge-outline rounded-full text-xs">{{ 6 + idx * 2 }} 分钟</span>
              <span class="badge rounded-full border-none bg-primary/12 text-xs text-primary">{{ idx < 2 ? '最近学习' : '待开始' }}</span>
            </div>
            <div class="mt-4 flex justify-end">
              <button type="button" class="btn btn-primary btn-sm rounded-full px-4" @click="startPractice(chapter.id)">
                <Icon icon="solar:play-line-duotone" class="text-base" />
                <span>开始练习</span>
              </button>
            </div>
          </article>
        </div>
        <div v-else class="mt-6 border border-dashed border-base-300 bg-base-200/40 px-6 py-12 text-center text-sm text-base-content/60">
          评价功能建设中
        </div>
      </section>
    </div>
  </WebShell>
</template>
