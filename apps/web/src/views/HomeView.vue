<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getCourses } from '../api/content';
import type { Course } from '../api/types';
import WebShell from '../components/WebShell.vue';

const router = useRouter();
const courses = ref<Course[]>([]);
const loading = ref(false);
const keyword = ref('');

const coverThemes = [
  {
    shell: 'from-[#ffedd8] via-[#fff6ef] to-[#ffd4af]',
    accent: 'bg-[#f78631]',
    eyebrow: '同步课',
  },
  {
    shell: 'from-[#38203d] via-[#661d76] to-[#ff53bf]',
    accent: 'bg-[#5ef0ff]',
    eyebrow: '英文原版',
  },
  {
    shell: 'from-[#dff7f3] via-[#f7fff5] to-[#f7e891]',
    accent: 'bg-[#f7c948]',
    eyebrow: '音乐启蒙',
  },
  {
    shell: 'from-[#1f2334] via-[#493167] to-[#fd5fb9]',
    accent: 'bg-[#96fdf9]',
    eyebrow: '场景口语',
  },
];

onMounted(async () => {
  loading.value = true;
  try {
    courses.value = await getCourses();
  } finally {
    loading.value = false;
  }
});

function openCourse(courseId: number) {
  router.push({ name: 'course', params: { courseId } });
}

function getCourseChapters(course: Course) {
  return course.chapters?.length || 0;
}

function getCourseSentences(course: Course) {
  return (
    course.chapters?.reduce((total, chapter) => total + (chapter.sentences?.length || 0), 0) || 0
  );
}

function getCourseProgress(course: Course, index: number) {
  const chapters = getCourseChapters(course);
  if (!chapters) return 0;
  const base = Math.min(92, chapters * 14);
  return index === 0 ? Math.max(base, 36) : Math.max(0, base - 18);
}

function getTheme(index: number) {
  return coverThemes[index % coverThemes.length];
}

const filteredCourses = computed(() =>
  courses.value.filter((course) => {
    const q = keyword.value.trim().toLowerCase();
    if (!q) return true;
    return (
      course.title.toLowerCase().includes(q) ||
      (course.description || '').toLowerCase().includes(q)
    );
  }),
);

const ownedCount = computed(() => filteredCourses.value.length);
const totalGoal = 20;
const packageProgress = computed(() => Math.min(100, Math.round((ownedCount.value / totalGoal) * 100)));
</script>

<template>
  <WebShell active-menu="mine">
    <div class="mx-auto flex w-full max-w-[1560px] flex-col gap-4">
      <section class="rounded-[2rem] border border-base-300/70 bg-base-100 shadow-sm">
        <div class="flex flex-col gap-4 border-b border-base-300/70 px-5 py-5 xl:flex-row xl:items-center xl:justify-between xl:px-7">
          <div class="flex min-w-0 items-center gap-3">
            <div class="flex h-11 w-11 items-center justify-center rounded-2xl bg-base-200 text-base-content">
              <Icon icon="solar:folder-with-files-linear" class="text-2xl" />
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-3">
                <h1 class="text-[1.9rem] font-black tracking-[-0.04em] text-base-content">我的课程包</h1>
                <div class="hidden items-center gap-2 text-sm text-base-content/48 sm:flex">
                  <span>课程包</span>
                  <span class="text-lg font-black text-base-content">{{ ownedCount }}</span>
                  <span>/ {{ totalGoal }}</span>
                </div>
                <progress class="progress progress-primary hidden h-2.5 w-32 rounded-full sm:block" :value="packageProgress" max="100"></progress>
                <button type="button" class="btn btn-primary btn-sm rounded-2xl px-4">
                  <Icon icon="solar:crown-minimalistic-linear" class="text-base" />
                  升级
                </button>
              </div>
            </div>
          </div>

          <div class="flex flex-col gap-3 sm:flex-row">
            <label class="input flex h-12 w-full items-center gap-2 rounded-2xl border border-base-300 bg-base-100 px-4 sm:w-[320px]">
              <Icon icon="solar:magnifer-linear" class="text-lg text-base-content/38" />
              <input v-model="keyword" type="text" class="grow" placeholder="搜索我的课程包..." />
              <span class="hidden rounded-xl bg-base-200 px-2 py-1 text-[11px] text-base-content/40 lg:inline-flex">⌘ K</span>
            </label>
            <button type="button" class="btn btn-ghost rounded-2xl border border-base-300 bg-base-100 px-4">
              <Icon icon="solar:filter-linear" class="text-lg" />
              筛选
              <Icon icon="solar:alt-arrow-down-linear" class="text-base" />
            </button>
          </div>
        </div>

        <div class="space-y-5 px-5 py-5 xl:px-7 xl:py-6">
          <div class="alert border border-primary/12 bg-primary/6 text-base-content shadow-none">
            <Icon icon="solar:magic-stick-3-linear" class="text-xl text-primary" />
            <span class="text-sm font-medium">课程包商城里有更多学习资料，快去找一个适合您的吧</span>
            <button type="button" class="btn btn-primary btn-sm ml-auto rounded-2xl px-4" @click="router.push({ name: 'plaza' })">
              <Icon icon="solar:arrow-right-up-linear" class="text-base" />
              去课程广场
            </button>
          </div>

          <div v-if="loading" class="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
            <div
              v-for="idx in 8"
              :key="idx"
              class="card card-border overflow-hidden border-base-300 bg-base-100 shadow-sm"
            >
              <div class="skeleton h-52 w-full"></div>
              <div class="card-body gap-4">
                <div class="skeleton h-6 w-2/3"></div>
                <div class="skeleton h-4 w-full"></div>
                <div class="skeleton h-4 w-5/6"></div>
                <div class="skeleton h-2 w-full"></div>
              </div>
            </div>
          </div>

          <div v-else-if="filteredCourses.length" class="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            <article
              v-for="(course, idx) in filteredCourses"
              :key="course.id"
              class="card card-border overflow-hidden border-base-300 bg-base-100 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
            >
              <figure
                class="relative aspect-[4/2.2] overflow-hidden bg-gradient-to-br"
                :class="getTheme(idx).shell"
              >
                <div class="absolute inset-x-0 top-0 h-16 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.55),transparent_44%)]"></div>
                <div class="absolute right-4 top-4 rounded-full px-3 py-1 text-[11px] font-semibold text-white shadow-sm" :class="getTheme(idx).accent">
                  {{ getTheme(idx).eyebrow }}
                </div>
                <div class="absolute inset-x-4 top-4 bottom-4 rounded-[1.4rem] border border-white/45 bg-white/58 backdrop-blur-sm"></div>
                <div class="absolute inset-x-8 top-12 space-y-2">
                  <p class="text-[11px] uppercase tracking-[0.26em] text-base-content/38">Course Pack</p>
                  <h2 class="line-clamp-2 max-w-[13ch] text-4xl font-black leading-[1.04] tracking-[-0.05em] text-base-content">
                    {{ course.title }}
                  </h2>
                </div>
              </figure>

              <div class="card-body gap-4 p-5">
                <div>
                  <h3 class="line-clamp-2 text-[1.65rem] font-black leading-tight tracking-[-0.04em] text-base-content">
                    {{ course.title }}
                  </h3>
                  <p class="mt-3 line-clamp-3 min-h-[5rem] text-sm leading-7 text-base-content/58">
                    {{ course.description || '适合基础入门和章节式句子练习。' }}
                  </p>
                </div>

                <div class="space-y-2">
                  <div class="flex items-center justify-between text-sm text-base-content/55">
                    <span>{{ getCourseChapters(course) }}/{{ Math.max(getCourseChapters(course), 1) }} 课程</span>
                    <span>{{ getCourseProgress(course, idx) }}% 完成</span>
                  </div>
                  <progress class="progress progress-primary h-2.5 rounded-full" :value="getCourseProgress(course, idx)" max="100"></progress>
                </div>

                <div class="card-actions items-center justify-between">
                  <div class="flex items-center gap-3 text-sm text-base-content/48">
                    <span>{{ getCourseSentences(course) || getCourseChapters(course) * 12 }} 句内容</span>
                    <span class="status status-primary status-sm"></span>
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm rounded-2xl px-4 text-primary" @click="openCourse(course.id)">
                    进入课程
                    <Icon icon="solar:arrow-right-linear" class="text-base" />
                  </button>
                </div>
              </div>
            </article>
          </div>

          <div
            v-else
            class="flex min-h-80 flex-col items-center justify-center rounded-[1.8rem] border border-dashed border-base-300 bg-base-200/50 text-center"
          >
            <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Icon icon="solar:folder-open-linear" class="text-3xl" />
            </div>
            <h2 class="mt-4 text-2xl font-black tracking-tight">没有找到匹配的课程包</h2>
            <p class="mt-2 max-w-md text-sm leading-7 text-base-content/55">
              可以换个关键词搜索，或者直接去课程包商城浏览更多内容。
            </p>
          </div>
        </div>
      </section>
    </div>
  </WebShell>
</template>
