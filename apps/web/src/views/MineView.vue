<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getLearnedCourses, removeLearnedCourse } from '../api/content';
import type { Course } from '../api/types';
import WebShell from '../components/WebShell.vue';

defineOptions({ name: 'MineView' });

const router = useRouter();
const courses = ref<Course[]>([]);
const loading = ref(true);
const keyword = ref('');

const coverThemes = [
  'from-[#E8EEFF] via-[#F6F8FF] to-[#C9D9FF]',
  'from-[#2A2B61] via-[#4D3A8F] to-[#B166F8]',
  'from-[#E7F5FF] via-[#EEFDFB] to-[#9BD8FF]',
  'from-[#FFE9E8] via-[#FFF5F1] to-[#FFC9BC]',
  'from-[#F3F0FF] via-[#F7F4FF] to-[#D5C7FF]',
  'from-[#E6FFF8] via-[#ECFFF8] to-[#9EE9D3]',
];

onMounted(loadLearnedCourses);

async function loadLearnedCourses() {
  loading.value = true;
  try {
    courses.value = await getLearnedCourses();
  } finally {
    loading.value = false;
  }
}

async function removeCourse(courseId: number) {
  await removeLearnedCourse(courseId);
  courses.value = courses.value.filter((course) => course.id !== courseId);
}

function openCourse(courseId: number) {
  router.push({ name: 'course', params: { courseId }, query: { source: 'mine' } });
}

function getTheme(index: number) {
  return coverThemes[index % coverThemes.length];
}

function getCourseSentences(course: Course) {
  return course.chapters?.reduce((total, chapter) => total + (chapter.sentences?.length || 0), 0) || 0;
}

function getCompletedChapterCount(course: Course) {
  return course.chapters?.filter((chapter) => (chapter.userProgress?.completionCount || 0) > 0).length || 0;
}

function getCourseProgressPercent(course: Course) {
  const total = course.chapters?.length || 0;
  if (!total) return 0;
  return Math.max(0, Math.round((getCompletedChapterCount(course) / total) * 100));
}

function getLearnerCount(course: Course, index: number) {
  return 1800 + getCourseSentences(course) * 23 + index * 911;
}

function getAuthorName(course: Course, index: number) {
  if (course.title.includes('三年级') || course.title.includes('人教')) return '官方';
  if (course.title.includes('Song') || course.title.includes('音乐')) return 'Pebble321';
  return ['小鸟英语', 'Amit Jones', 'David Sharma', 'Pebble321'][index % 4];
}

function formatCount(value: number) {
  return value.toLocaleString('zh-CN');
}

const filteredCourses = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  return courses.value.filter((course) => {
    if (!q) return true;
    return `${course.title} ${course.description || ''}`.toLowerCase().includes(q);
  });
});

</script>

<template>
  <WebShell active-menu="mine">
    <div class="mx-auto flex w-full max-w-[1620px] flex-col">
      <section class="px-1">
        <Transition name="view-fade" mode="out-in">
          <div
            v-if="loading"
            key="loading"
            class="flex min-h-[320px] items-center justify-center rounded-lg bg-base-200/35"
          >
            <div class="flex flex-col items-center gap-3 text-base-content/55">
              <span class="loading loading-dots loading-lg text-primary"></span>
              <span class="text-sm font-medium tracking-wide">正在加载你的课程包...</span>
            </div>
          </div>

          <div v-else-if="filteredCourses.length" key="list" class="grid gap-4 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5">
            <article
              v-for="(course, idx) in filteredCourses"
              :key="course.id"
              class="group relative flex cursor-pointer flex-col overflow-hidden rounded-lg border border-base-300/70 bg-base-100 transition duration-200 hover:border-primary/25"
              @click="openCourse(course.id)"
            >
              <figure class="relative aspect-video overflow-hidden bg-gradient-to-br" :class="getTheme(idx)">
                <img
                  v-if="course.coverUrl"
                  :src="course.coverUrl"
                  :alt="course.title"
                  class="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                />
                <div
                  v-if="course.coverUrl"
                  class="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-black/10"
                ></div>
                <div class="absolute right-3 top-3 badge border border-base-300/70 bg-base-100 px-3 py-2 text-[11px] font-semibold text-base-content shadow-none">
                  {{ getCompletedChapterCount(course) }}/{{ course.chapters?.length || 0 }} 章节
                </div>
                <button
                  type="button"
                  class="btn btn-circle btn-xs absolute left-3 top-3 border border-base-300/70 bg-base-100 text-base-content shadow-none hover:bg-base-100"
                  @click.stop="removeCourse(course.id)"
                >
                  <Icon icon="solar:trash-bin-minimalistic-linear" class="text-sm" />
                </button>
                <div class="absolute inset-x-4 bottom-3">
                  <h2 class="line-clamp-2 text-[1.08rem] font-extrabold leading-tight text-white drop-shadow-sm">
                    {{ course.title }}
                  </h2>
                </div>
              </figure>

              <div class="flex flex-1 flex-col gap-3 px-4 py-4">
                <p class="line-clamp-2 min-h-[2.9rem] text-sm leading-6 text-base-content/62">
                  {{ course.description || '从基础到场景表达，适合章节化持续练习。' }}
                </p>

                <div class="rounded-md bg-base-200/40 px-3 py-2.5">
                  <div class="mb-2 flex items-center justify-between text-xs font-medium text-base-content/62">
                    <span>学习进度</span>
                    <span>{{ getCourseProgressPercent(course) }}%</span>
                  </div>
                  <progress class="progress progress-primary h-1.5 rounded-full" :value="getCourseProgressPercent(course)" max="100"></progress>
                </div>

                <div class="mt-auto flex items-center justify-between pt-3 text-sm text-base-content/60">
                  <span class="inline-flex items-center gap-2 truncate">
                    <Icon icon="solar:user-rounded-linear" class="text-base" />
                    {{ getAuthorName(course, idx) }}
                  </span>
                  <span class="inline-flex items-center gap-2 font-medium">
                    <Icon icon="solar:users-group-rounded-linear" class="text-base" />
                    {{ formatCount(getLearnerCount(course, idx)) }}
                  </span>
                </div>
              </div>
            </article>
          </div>

          <div v-else key="empty" class="hero rounded-xl border border-base-300/70 bg-base-100 py-20">
            <div class="hero-content text-center">
              <div class="max-w-md">
                <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Icon icon="solar:folder-open-linear" class="text-3xl" />
                </div>
                <h2 class="mt-4 text-2xl font-black tracking-tight">你的课程包还是空的</h2>
                <p class="mt-2 text-sm leading-7 text-base-content/55">开始练习过的课程会自动加入这里。你也可以先去课程广场挑选内容。</p>
              </div>
            </div>
          </div>
        </Transition>
      </section>
    </div>
  </WebShell>
</template>

<style scoped>
.view-fade-enter-active,
.view-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.view-fade-enter-from,
.view-fade-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
