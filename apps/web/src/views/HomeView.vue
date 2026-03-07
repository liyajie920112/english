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
const activeTab = ref('recommend');
const keyword = ref('');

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
</script>

<template>
  <WebShell active-menu="market">
    <div class="mx-auto flex w-full max-w-[1440px] flex-col gap-4">
      <section class="app-panel overflow-hidden">
        <div class="grid gap-5 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:px-7 lg:py-6">
          <div class="space-y-5">
            <div class="badge badge-primary badge-outline badge-lg rounded-full">课程包商城</div>
            <div class="space-y-3">
              <h1 class="app-title text-4xl md:text-5xl">用一套更顺手的方式练英语句子</h1>
              <p class="max-w-3xl text-base leading-7 text-base-content/70 md:text-lg">
                保留章节式学习路径，把课程浏览、句子练习和答案反馈做成更轻的操作流。
              </p>
            </div>
            <div class="stats stats-vertical border border-base-300/70 bg-base-100 shadow-sm sm:stats-horizontal">
              <div class="stat py-4">
                <div class="stat-title">课程数量</div>
                <div class="stat-value text-primary">{{ courses.length }}</div>
                <div class="stat-desc">可立即进入章节学习</div>
              </div>
              <div class="stat py-4">
                <div class="stat-title">练习模式</div>
                <div class="stat-value text-secondary-content">听写</div>
                <div class="stat-desc">逐词输入 + 自动校验</div>
              </div>
            </div>
          </div>

          <div class="grid gap-4">
            <div class="rounded-[1.6rem] border border-primary/20 bg-gradient-to-br from-primary/15 via-base-100 to-base-100 p-5 shadow-sm">
              <p class="text-xs uppercase tracking-[0.3em] text-primary/70">Search</p>
              <label class="input input-bordered mt-4 flex items-center gap-2 rounded-2xl border-base-300 bg-base-100">
                <Icon icon="solar:magnifer-linear" class="text-lg text-base-content/45" />
                <input v-model="keyword" type="text" class="grow" placeholder="搜索课程包..." />
              </label>
              <div class="mt-4 flex flex-wrap gap-2">
                <button
                  v-for="tab in [
                    { key: 'recommend', label: '推荐' },
                    { key: 'featured', label: '精选' },
                    { key: 'community', label: '社区' },
                  ]"
                  :key="tab.key"
                  type="button"
                  class="btn btn-sm rounded-full"
                  :class="activeTab === tab.key ? 'btn-primary' : 'btn-ghost'"
                  @click="activeTab = tab.key"
                >
                  {{ tab.label }}
                </button>
              </div>
            </div>
            <div class="rounded-[1.6rem] border border-base-300/70 bg-base-100 p-5 shadow-sm">
              <p class="text-sm font-semibold">本页目标</p>
              <p class="mt-2 leading-7 text-base-content/65">
                先找到课程，再进入章节详情，最后无缝切进练习页。用户不需要在多个复杂页面之间反复跳。
              </p>
            </div>
          </div>
        </div>
      </section>

      <section class="app-panel px-5 py-5 lg:px-7 lg:py-6">
        <div class="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p class="text-sm font-semibold uppercase tracking-[0.28em] text-base-content/45">Recommended</p>
            <h2 class="mt-2 text-3xl font-black tracking-tight">推荐课程</h2>
            <p class="mt-2 text-base-content/65">精选优质课程，点击课程卡片即可进入详情和章节练习。</p>
          </div>
          <div class="badge badge-outline badge-lg rounded-full">{{ filteredCourses.length }} 个结果</div>
        </div>

        <div v-if="loading" class="mt-6 flex min-h-44 items-center justify-center rounded-[1.6rem] border border-dashed border-base-300 bg-base-200/60">
          <span class="loading loading-spinner loading-lg text-primary"></span>
        </div>

        <div v-else class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article
            v-for="(course, idx) in filteredCourses"
            :key="course.id"
            class="card cursor-pointer overflow-hidden rounded-[1.8rem] border border-base-300/70 bg-base-100 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl"
            @click="openCourse(course.id)"
          >
            <div
              class="relative h-44 overflow-hidden"
              :style="{
                background: `linear-gradient(145deg, hsl(${(idx * 43) % 360} 82% 78%), hsl(${(idx * 37 + 90) % 360} 76% 60%))`,
              }"
            >
              <div class="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.42),transparent_30%)]"></div>
              <div class="absolute left-4 top-4 badge badge-success rounded-full border-none text-white">推荐</div>
              <div class="absolute bottom-4 left-4 right-4 rounded-2xl bg-black/20 px-4 py-3 text-white backdrop-blur-sm">
                <p class="text-xs uppercase tracking-[0.28em] text-white/70">Sentence Drill</p>
                <h3 class="mt-2 line-clamp-2 text-2xl font-black">{{ course.title }}</h3>
              </div>
            </div>
            <div class="card-body gap-4 p-5">
              <p class="line-clamp-2 min-h-[3.25rem] text-sm leading-6 text-base-content/65">
                {{ course.description || '按章节完成句子听写与口语练习。' }}
              </p>
              <div class="card-actions items-center justify-between">
                <span class="badge badge-outline rounded-full">{{ course.chapters?.length || 0 }} 个章节</span>
                <button type="button" class="btn btn-primary btn-sm rounded-full px-5">
                  <Icon icon="solar:arrow-right-up-linear" class="text-base" />
                  <span>进入课程</span>
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>
  </WebShell>
</template>
