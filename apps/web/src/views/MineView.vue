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
const removeConfirmVisible = ref(false);
const removeTargetCourse = ref<Course | null>(null);
const removing = ref(false);

const coverThemes = [
  'from-[#ffffff] via-[#f6f5f4] to-[#e9e5e2]',
  'from-[#f2f9ff] via-[#f7fbff] to-[#dceeff]',
  'from-[#f7f6f4] via-[#f0ece8] to-[#e2ddd8]',
  'from-[#f2f9ff] via-[#eef7ff] to-[#dae9f8]',
  'from-[#ffffff] via-[#f5f4f2] to-[#e8e4df]',
  'from-[#f4f9ff] via-[#ecf6ff] to-[#dcecfb]',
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

function openRemoveConfirm(course: Course) {
  removeTargetCourse.value = course;
  removeConfirmVisible.value = true;
}

function closeRemoveConfirm() {
  removeConfirmVisible.value = false;
  removeTargetCourse.value = null;
}

async function confirmRemoveCourse() {
  if (!removeTargetCourse.value || removing.value) return;
  removing.value = true;
  try {
    const courseId = removeTargetCourse.value.id;
    await removeLearnedCourse(courseId);
    courses.value = courses.value.filter((course) => course.id !== courseId);
    closeRemoveConfirm();
  } finally {
    removing.value = false;
  }
}

function openCourse(courseId: number) {
  router.push({ name: 'course-mine', params: { courseId } });
}

function getTheme(index: number) {
  return coverThemes[index % coverThemes.length];
}

function getCompletedChapterCount(course: Course) {
  return course.chapters?.filter((chapter) => (chapter.userProgress?.completionCount || 0) > 0).length || 0;
}

function getCourseProgressPercent(course: Course) {
  const total = course.chapters?.length || 0;
  if (!total) return 0;
  return Math.max(0, Math.round((getCompletedChapterCount(course) / total) * 100));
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
            class="flex min-h-[320px] items-center justify-center rounded-lg border border-base-300/70 bg-base-200"
          >
            <div class="flex flex-col items-center gap-3 text-base-content/55">
              <span class="loading loading-dots loading-lg text-primary"></span>
              <span class="text-sm font-medium tracking-wide">正在加载你的课程包...</span>
            </div>
          </div>

          <div v-else-if="filteredCourses.length" key="list" class="grid gap-3 md:grid-cols-3 xl:grid-cols-6 2xl:grid-cols-8">
            <article
              v-for="(course, idx) in filteredCourses"
              :key="course.id"
              class="group relative flex aspect-[3/4] cursor-pointer flex-col overflow-visible rounded-lg border border-base-300/70 bg-base-100 transition duration-200 hover:-translate-y-0.5 hover:border-primary/30"
              @click="openCourse(course.id)"
            >
              <div class="flex h-full flex-col overflow-hidden rounded-[inherit]">
                <figure class="relative min-h-0 flex-1 overflow-hidden bg-gradient-to-br" :class="getTheme(idx)">
                  <img
                    v-if="course.coverUrl"
                    :src="course.coverUrl"
                    :alt="course.title"
                    class="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.035]"
                  />
                  <div
                    v-if="course.coverUrl"
                    class="absolute inset-0 bg-gradient-to-t from-black/30 via-black/10 to-transparent"
                  ></div>
                  <div
                    v-if="!course.coverUrl"
                    class="absolute inset-0 grid place-items-center text-base-content/70"
                  >
                    <div class="flex flex-col items-center gap-2">
                      <Icon icon="solar:book-2-linear" class="text-3xl" />
                      <span class="text-xs font-semibold">课程封面</span>
                    </div>
                  </div>

                  <div class="absolute inset-x-0 bottom-0 p-2.5">
                    <div class="rounded-md border border-white/25 bg-black/42 px-2.5 py-2 backdrop-blur-[1px]">
                      <div class="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-white/90">
                        <span>{{ getCompletedChapterCount(course) }}/{{ course.chapters?.length || 0 }} 章节</span>
                        <span>{{ getCourseProgressPercent(course) }}%</span>
                      </div>
                      <div class="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                        <div
                          class="h-full rounded-full bg-white transition-all duration-300"
                          :style="{ width: `${getCourseProgressPercent(course)}%` }"
                        ></div>
                      </div>
                    </div>
                  </div>
                </figure>

                <div class="border-t border-base-300/65 bg-base-100 px-3 py-2.5">
                  <h2 class="line-clamp-2 min-h-[2.5rem] text-[14px] font-extrabold leading-5 text-base-content">
                    {{ course.title }}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                class="absolute right-1 top-1 z-20 inline-flex h-8 w-8 cursor-pointer items-center justify-center text-red-500 transition-all duration-200 hover:scale-110 hover:text-red-600"
                @click.stop="openRemoveConfirm(course)"
              >
                <Icon icon="solar:heart-bold" class="text-[16px] leading-none transition-transform duration-200 hover:scale-125" />
              </button>
            </article>
          </div>

          <div v-else key="empty" class="hero rounded-xl border border-base-300/70 bg-base-100 py-20 shadow-none">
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

      <div v-if="removeConfirmVisible" class="modal modal-open">
        <div class="modal-box max-w-md rounded-xl border border-base-300 bg-base-100 p-5 shadow-xl">
          <h3 class="text-lg font-bold text-base-content">课程删除</h3>
          <p class="mt-3 text-sm leading-6 text-base-content/72">
            确定要删除课程 【{{ removeTargetCourse?.title || '' }}】吗？此操作不可恢复。
          </p>
          <div class="mt-5 flex justify-end gap-2">
            <button type="button" class="btn btn-ghost btn-sm" :disabled="removing" @click="closeRemoveConfirm">取消</button>
            <button type="button" class="btn btn-error btn-sm text-white" :disabled="removing" @click="confirmRemoveCourse">
              {{ removing ? '删除中...' : '确认删除' }}
            </button>
          </div>
        </div>
        <button type="button" class="modal-backdrop" @click="closeRemoveConfirm">关闭</button>
      </div>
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
