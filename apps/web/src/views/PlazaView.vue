<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getCourseCategoryTree, getCourses } from '../api/content';
import type { Course, CourseCategoryTreeNode } from '../api/types';
import WebShell from '../components/WebShell.vue';

const router = useRouter();
const courses = ref<Course[]>([]);
const categoryTree = ref<CourseCategoryTreeNode[]>([]);
const loading = ref(true);
const keyword = ref('');
const selectedCategoryPath = ref<number[]>([]);

const coverThemes = [
  {
    shell: 'from-[#dbe7ff] via-[#f4f7ff] to-[#b4ceff]',
    accent: 'badge-success',
    eyebrow: '免费 30 课',
  },
  {
    shell: 'from-[#38203d] via-[#661d76] to-[#ff53bf]',
    accent: 'badge-success',
    eyebrow: '免费 8 课',
  },
  {
    shell: 'from-[#dae9ff] via-[#fff6ef] to-[#fdd87a]',
    accent: 'badge-success',
    eyebrow: '免费 20 课',
  },
  {
    shell: 'from-[#f4dae6] via-[#ffedf7] to-[#ffc0df]',
    accent: 'badge-success',
    eyebrow: '免费 13 课',
  },
  {
    shell: 'from-[#efe7d6] via-[#fffef7] to-[#d4cfbd]',
    accent: 'badge-success',
    eyebrow: '免费 8 课',
  },
  {
    shell: 'from-[#efe4c4] via-[#fff7e3] to-[#f7b549]',
    accent: 'badge-success',
    eyebrow: '免费 13 课',
  },
  {
    shell: 'from-[#0e7a73] via-[#0f9188] to-[#dff8f5]',
    accent: 'badge-success',
    eyebrow: '免费 6 课',
  },
  {
    shell: 'from-[#ffe4e4] via-[#fff1f1] to-[#ffbdbd]',
    accent: 'badge-success',
    eyebrow: '免费 24 课',
  },
];

onMounted(async () => {
  loading.value = true;
  try {
    const [courseData, categoryData] = await Promise.all([getCourses(), getCourseCategoryTree()]);
    courses.value = courseData;
    categoryTree.value = categoryData;
  } finally {
    loading.value = false;
  }
});

function getTheme(index: number) {
  return coverThemes[index % coverThemes.length];
}

function getCourseChapters(course: Course) {
  return course.chapters?.length || 0;
}

function getCourseSentences(course: Course) {
  return course.chapters?.reduce((total, chapter) => total + (chapter.sentences?.length || 0), 0) || 0;
}

function getLearnerCount(course: Course, index: number) {
  return 2600 + getCourseSentences(course) * 41 + index * 1373;
}

function getAuthorName(course: Course, index: number) {
  if (course.title.includes('三年级') || course.title.includes('人教')) return '官方';
  if (course.title.includes('Song') || course.title.includes('音乐')) return 'Pebble321';
  if (course.title.includes('对话') || course.title.includes('口语')) return '官方';
  return ['Amit Jones', 'cxy', 'David Sharma', 'Pebble321'][index % 4];
}

function formatCount(value: number) {
  return value.toLocaleString('zh-CN');
}

function findCategoryById(nodes: CourseCategoryTreeNode[], id: number): CourseCategoryTreeNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const child = findCategoryById(node.children || [], id);
    if (child) return child;
  }
  return null;
}

const categoryLevels = computed(() => {
  const levels: CourseCategoryTreeNode[][] = [];
  let currentNodes = categoryTree.value;

  if (currentNodes.length) {
    levels.push(currentNodes);
  }

  for (const id of selectedCategoryPath.value) {
    const current = currentNodes.find((node) => node.id === id);
    if (!current || !current.children?.length) break;
    currentNodes = current.children;
    levels.push(currentNodes);
  }

  return levels;
});

const activeCategoryNode = computed(() => {
  const activeId = selectedCategoryPath.value.at(-1);
  if (activeId == null) return null;
  return findCategoryById(categoryTree.value, activeId);
});

function collectCategoryIds(node: CourseCategoryTreeNode): number[] {
  return [node.id, ...node.children.flatMap((child) => collectCategoryIds(child))];
}

const activeCategoryIds = computed(() => {
  const match = activeCategoryNode.value;
  if (!match) return null;
  return collectCategoryIds(match);
});

function toggleCategory(level: number, categoryId: number) {
  const currentId = selectedCategoryPath.value[level];
  if (currentId === categoryId) {
    selectedCategoryPath.value = selectedCategoryPath.value.slice(0, level);
    return;
  }

  selectedCategoryPath.value = [...selectedCategoryPath.value.slice(0, level), categoryId];
}

function resetCategorySelection() {
  selectedCategoryPath.value = [];
}

const filteredCourses = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  return courses.value.filter((course) => {
    const matchesKeyword = !q || `${course.title} ${course.description || ''}`.toLowerCase().includes(q);
    const matchesCategory = !activeCategoryIds.value || (course.categoryId != null && activeCategoryIds.value.includes(course.categoryId));
    return matchesKeyword && matchesCategory;
  });
});

function openCourse(courseId: number) {
  router.push({ name: 'course', params: { courseId }, query: { source: 'plaza' } });
}
</script>

<template>
  <WebShell active-menu="market">
    <div class="mx-auto flex w-full max-w-[1620px] flex-col gap-5">
      <section class="flex flex-col gap-4 px-2 pt-1 xl:flex-row xl:items-start xl:justify-between">
        <div class="min-w-0 flex-1">
          <div class="flex flex-col gap-2.5 xl:gap-3">
            <div class="flex flex-wrap items-center gap-x-6 gap-y-2 xl:gap-x-8">
              <button
                type="button"
                class="border-b-2 px-1 pb-1.5 text-base font-semibold transition"
                :class="selectedCategoryPath.length === 0 ? 'border-primary text-base-content' : 'border-transparent text-base-content/55 hover:text-base-content'"
                @click="resetCategorySelection"
              >
                全部课程
              </button>
              <button
                v-for="category in categoryLevels[0] || []"
                :key="category.id"
                type="button"
                class="border-b-2 px-1 pb-1.5 text-base font-semibold transition"
                :class="selectedCategoryPath[0] === category.id ? 'border-primary text-base-content' : 'border-transparent text-base-content/55 hover:text-base-content'"
                @click="toggleCategory(0, category.id)"
              >
                {{ category.name }}
              </button>
            </div>

            <div
              v-for="(levelCategories, levelIndex) in categoryLevels.slice(1)"
              :key="`level-${levelIndex + 1}`"
              class="flex flex-wrap items-center gap-x-5 gap-y-2 pl-1 xl:gap-x-6"
            >
              <button
                v-for="category in levelCategories"
                :key="category.id"
                type="button"
                class="border-b-2 px-1 pb-1.5 text-base font-semibold transition"
                :class="selectedCategoryPath[levelIndex + 1] === category.id ? 'border-primary text-base-content' : 'border-transparent text-base-content/52 hover:text-base-content'"
                @click="toggleCategory(levelIndex + 1, category.id)"
              >
                {{ category.name }}
              </button>
            </div>
          </div>
        </div>

        <div class="flex flex-col gap-3 sm:flex-row sm:items-center xl:justify-end">
          <label class="input h-12 rounded-2xl border-base-300 bg-base-100 sm:w-[320px]">
            <Icon icon="solar:magnifer-linear" class="text-lg text-base-content/40" />
            <input v-model="keyword" type="text" placeholder="搜索课程广场..." class="grow" />
            <span class="hidden rounded-xl bg-base-200 px-2 py-1 text-[11px] text-base-content/40 lg:inline-flex">⌘ K</span>
          </label>
        </div>
      </section>

      <section class="px-1">
        <div class="mb-4 flex items-center justify-between gap-3 px-1">
          <div class="flex items-center gap-2 text-base-content/70">
            <Icon icon="solar:widget-4-linear" class="text-lg" />
            <span class="text-lg font-semibold">共 {{ courses.length }} 个课程包</span>
          </div>
          <div class="hidden items-center gap-2 text-sm text-base-content/45 md:flex">
            <span class="status status-primary status-sm"></span>
            可自由选择喜欢的课程开始学习
          </div>
        </div>

        <Transition name="view-fade" mode="out-in">
          <div
            v-if="loading"
            key="loading"
            class="flex min-h-[320px] items-center justify-center rounded-[2rem] border border-base-300/70 bg-base-100/80"
          >
            <div class="flex flex-col items-center gap-3 text-base-content/55">
              <span class="loading loading-dots loading-lg text-primary"></span>
              <span class="text-sm font-medium tracking-wide">正在加载课程广场...</span>
            </div>
          </div>

          <div v-else-if="filteredCourses.length" key="list" class="grid gap-5 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5">
            <article
              v-for="(course, idx) in filteredCourses"
              :key="course.id"
              class="card card-border cursor-pointer overflow-hidden rounded-[1.6rem] border-[2px] border-primary/18 bg-base-100 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
              @click="openCourse(course.id)"
            >
              <figure class="relative aspect-[4/3] overflow-hidden bg-gradient-to-br" :class="getTheme(idx).shell">
                <img
                  v-if="course.coverUrl"
                  :src="course.coverUrl"
                  :alt="course.title"
                  class="absolute inset-0 h-full w-full object-cover"
                />
                <div v-if="course.coverUrl" class="absolute inset-0 bg-gradient-to-t from-black/35 via-black/10 to-transparent"></div>
                <div class="absolute right-4 top-4 badge badge-lg border-0 bg-success px-3 py-3 font-bold text-success-content shadow-sm">
                  {{ getTheme(idx).eyebrow }}
                </div>
                <div class="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/18 to-transparent"></div>
                <div class="absolute inset-x-5 bottom-5">
                  <p class="text-[11px] uppercase tracking-[0.28em] text-base-content/40">Course Pack</p>
                  <h2 class="mt-2 line-clamp-3 text-[2rem] font-black leading-[1.04] tracking-[-0.05em] text-base-content">
                    {{ course.title }}
                  </h2>
                </div>
              </figure>

              <div class="card-body gap-3 px-5 py-4">
                <h3 class="line-clamp-2 text-[1.12rem] font-black leading-snug text-base-content">{{ course.title }}</h3>
                <p class="line-clamp-2 min-h-[3.4rem] text-sm leading-6 text-base-content/60">
                  {{ course.description || '从基础到场景表达，适合章节化持续练习。' }}
                </p>

                <div class="flex items-center justify-between text-sm text-base-content/60">
                  <span class="inline-flex items-center gap-2">
                    <Icon icon="solar:bookmark-square-minimalistic-linear" class="text-base" />
                    {{ getAuthorName(course, idx) }}
                  </span>
                  <span class="inline-flex items-center gap-2">
                    <Icon icon="solar:users-group-rounded-linear" class="text-base" />
                    {{ formatCount(getLearnerCount(course, idx)) }}
                  </span>
                </div>

              </div>
            </article>
          </div>

          <div v-else key="empty" class="hero rounded-[2rem] border border-dashed border-base-300 bg-base-100/70 py-20">
            <div class="hero-content text-center">
              <div class="max-w-md">
                <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Icon icon="solar:widget-add-linear" class="text-3xl" />
                </div>
                <h2 class="mt-4 text-2xl font-black tracking-tight">没有找到匹配课程</h2>
                <p class="mt-2 text-sm leading-7 text-base-content/55">可以切换分类或更换关键词，继续在课程广场里挑选喜欢的内容。</p>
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
