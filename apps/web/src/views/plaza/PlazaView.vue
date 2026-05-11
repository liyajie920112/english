<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getCourseCategoryTree, getCoursePage, submitCourseRequest } from '../../api/content';
import type { Course, CourseCategoryTreeNode, CourseRequestPayload } from '../../api/types';
import CourseAutoCover from './components/CourseAutoCover.vue';
import WebShell from '../../components/WebShell.vue';

const router = useRouter();
const route = useRoute();
const courses = ref<Course[]>([]);
const categoryTree = ref<CourseCategoryTreeNode[]>([]);
const loading = ref(true);
const keyword = ref('');
const searchInput = ref('');
const selectedCategoryPath = ref<string[]>([]);
const page = ref(1);
const pageSize = 24;
const total = ref(0);
const totalPages = ref(1);
let loadRequestId = 0;
let syncingFromRoute = false;
let syncingToRoute = false;
const requestModalOpen = ref(false);
const requestSubmitting = ref(false);
const requestError = ref('');
const requestSuccess = ref('');
const requestForm = ref<CourseRequestPayload>({
  courseName: '',
  resourceLink: '',
  courseSummary: '',
  learningGoals: '',
  targetAudience: '',
});

const coverThemes = [
  'from-[#ffffff] via-[#f6f5f4] to-[#e9e5e2]',
  'from-[#f2f9ff] via-[#f7fbff] to-[#dceeff]',
  'from-[#f7f6f4] via-[#f0ece8] to-[#e2ddd8]',
  'from-[#f2f9ff] via-[#eef7ff] to-[#dae9f8]',
  'from-[#ffffff] via-[#f5f4f2] to-[#e8e4df]',
  'from-[#f4f9ff] via-[#ecf6ff] to-[#dcecfb]',
  'from-[#f7f5f2] via-[#f1ece7] to-[#e7e1da]',
  'from-[#f2f8ff] via-[#eff7ff] to-[#deedf9]',
];

onMounted(async () => {
  syncingFromRoute = true;
  try {
    initStateFromRoute();
    categoryTree.value = await getCourseCategoryTree();
    restoreCategoryPathFromQuery();
    await loadCourses();
  } finally {
    syncingFromRoute = false;
  }
});

function getTheme(index: number) {
  return coverThemes[index % coverThemes.length];
}

function getCourseChapters(course: Course) {
  return course.chapters?.length || 0;
}

function getCourseSentences(course: Course) {
  return (
    course.chapters?.reduce(
      (total, chapter) => total + (chapter.sentenceCount ?? chapter.sentences?.length ?? 0),
      0,
    ) || 0
  );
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

function getCategoryKey(category: CourseCategoryTreeNode) {
  return category.publicId;
}

function findCategoryByKey(nodes: CourseCategoryTreeNode[], key: string): CourseCategoryTreeNode | null {
  for (const node of nodes) {
    if (getCategoryKey(node) === key) return node;
    const child = findCategoryByKey(node.children || [], key);
    if (child) return child;
  }
  return null;
}

function findCategoryPathByKey(nodes: CourseCategoryTreeNode[], key: string, stack: string[] = []): string[] {
  for (const node of nodes) {
    const currentKey = getCategoryKey(node);
    const nextStack = [...stack, currentKey];
    if (currentKey === key) return nextStack;
    const childPath = findCategoryPathByKey(node.children || [], key, nextStack);
    if (childPath.length) return childPath;
  }
  return [];
}

const categoryLevels = computed(() => {
  const levels: CourseCategoryTreeNode[][] = [];
  let currentNodes = categoryTree.value;

  if (currentNodes.length) {
    levels.push(currentNodes);
  }

  for (const id of selectedCategoryPath.value) {
    const current = currentNodes.find((node) => getCategoryKey(node) === id);
    if (!current || !current.children?.length) break;
    currentNodes = current.children;
    levels.push(currentNodes);
  }

  return levels;
});

const activeCategoryNode = computed(() => {
  const activeId = selectedCategoryPath.value.at(-1);
  if (activeId == null) return null;
  return findCategoryByKey(categoryTree.value, activeId);
});

const activeCategoryPublicId = computed(() => activeCategoryNode.value?.publicId ?? null);

const secondaryCategories = computed(() => {
  if (!selectedCategoryPath.value.length) return [];
  return categoryLevels.value[1] || [];
});

function toggleCategory(level: number, categoryKey: string) {
  const currentId = selectedCategoryPath.value[level];
  if (currentId === categoryKey) {
    selectedCategoryPath.value = selectedCategoryPath.value.slice(0, level);
    return;
  }

  selectedCategoryPath.value = [...selectedCategoryPath.value.slice(0, level), categoryKey];
}

function resetCategorySelection() {
  selectedCategoryPath.value = [];
}

function resetSecondaryCategorySelection() {
  selectedCategoryPath.value = selectedCategoryPath.value.slice(0, 1);
}

function normalizeRouteQueryValue(value: unknown) {
  return Array.isArray(value) ? String(value[0] || '') : String(value || '');
}

function initStateFromRoute() {
  const routeKeyword = normalizeRouteQueryValue(route.query.keyword).trim();
  const routePage = Number(normalizeRouteQueryValue(route.query.page));
  keyword.value = routeKeyword;
  searchInput.value = routeKeyword;
  page.value = Number.isInteger(routePage) && routePage > 0 ? routePage : 1;
}

function restoreCategoryPathFromQuery() {
  const categoryKey = normalizeRouteQueryValue(route.query.category).trim();
  if (!categoryKey) {
    selectedCategoryPath.value = [];
    return;
  }
  selectedCategoryPath.value = findCategoryPathByKey(categoryTree.value, categoryKey);
}

function syncQueryToRoute() {
  const nextQuery = {
    ...(keyword.value.trim() ? { keyword: keyword.value.trim() } : {}),
    ...(activeCategoryPublicId.value ? { category: activeCategoryPublicId.value } : {}),
    ...(page.value > 1 ? { page: String(page.value) } : {}),
  };
  const currentKeyword = normalizeRouteQueryValue(route.query.keyword).trim();
  const currentCategory = normalizeRouteQueryValue(route.query.category).trim();
  const currentPage = normalizeRouteQueryValue(route.query.page).trim();
  if (
    currentKeyword === (nextQuery.keyword || '') &&
    currentCategory === (nextQuery.category || '') &&
    currentPage === (nextQuery.page || '')
  ) {
    return;
  }

  syncingToRoute = true;
  void router.replace({
    name: 'plaza',
    query: nextQuery,
  }).finally(() => {
    syncingToRoute = false;
  });
}

async function refreshCoursesFromState() {
  if (!syncingFromRoute) syncQueryToRoute();
  await loadCourses();
}

async function loadCourses() {
  const requestId = ++loadRequestId;
  loading.value = true;
  try {
    const data = await getCoursePage({
      page: page.value,
      pageSize,
      keyword: keyword.value.trim(),
      categoryPublicId: activeCategoryPublicId.value,
    });
    if (requestId !== loadRequestId) return;
    courses.value = data.items;
    total.value = data.total;
    totalPages.value = data.totalPages || 1;
  } finally {
    if (requestId === loadRequestId) loading.value = false;
  }
}

function goPage(nextPage: number) {
  const normalized = Math.min(Math.max(nextPage, 1), totalPages.value);
  if (normalized === page.value) return;
  page.value = normalized;
  void refreshCoursesFromState();
}

const paginationItems = computed(() => {
  const maxItems = 7;
  if (totalPages.value <= maxItems) {
    return Array.from({ length: totalPages.value }, (_, index) => index + 1);
  }

  const start = Math.max(1, Math.min(page.value - 3, totalPages.value - maxItems + 1));
  return Array.from({ length: maxItems }, (_, index) => start + index);
});

watch(activeCategoryPublicId, () => {
  if (syncingFromRoute) return;
  page.value = 1;
  void refreshCoursesFromState();
});

watch(
  () => route.query,
  () => {
    if (syncingToRoute) return;
    syncingFromRoute = true;
    initStateFromRoute();
    restoreCategoryPathFromQuery();
    void loadCourses().finally(() => {
      syncingFromRoute = false;
    });
  },
);

function submitSearch() {
  const nextKeyword = searchInput.value.trim();
  if (nextKeyword === keyword.value.trim() && page.value === 1) return;
  keyword.value = nextKeyword;
  page.value = 1;
  void refreshCoursesFromState();
}

function clearSearch() {
  if (!searchInput.value && !keyword.value) return;
  searchInput.value = '';
  keyword.value = '';
  page.value = 1;
  void refreshCoursesFromState();
}

watch(searchInput, (value) => {
  if (!value && keyword.value) clearSearch();
});

function openCourse(coursePublicId: string) {
  router.push({ name: 'course-plaza', params: { coursePublicId } });
}

function openRequestModal() {
  requestError.value = '';
  requestSuccess.value = '';
  requestModalOpen.value = true;
}

function closeRequestModal() {
  if (requestSubmitting.value) return;
  requestModalOpen.value = false;
}

function resetRequestForm() {
  requestForm.value = {
    courseName: '',
    resourceLink: '',
    courseSummary: '',
    learningGoals: '',
    targetAudience: '',
  };
}

function validateRequestForm() {
  const payload = {
    courseName: requestForm.value.courseName.trim(),
    resourceLink: requestForm.value.resourceLink.trim(),
    courseSummary: requestForm.value.courseSummary.trim(),
    learningGoals: requestForm.value.learningGoals.trim(),
    targetAudience: requestForm.value.targetAudience.trim(),
  };

  if (!payload.courseName || !payload.resourceLink || !payload.courseSummary || !payload.learningGoals || !payload.targetAudience) {
    return { ok: false as const, message: '请完整填写所有字段' };
  }

  try {
    const url = new URL(payload.resourceLink);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { ok: false as const, message: '课程资料网盘链接格式不正确' };
    }
  } catch {
    return { ok: false as const, message: '课程资料网盘链接格式不正确' };
  }

  if (payload.courseSummary.length > 50 || payload.learningGoals.length > 50 || payload.targetAudience.length > 50) {
    return { ok: false as const, message: '课程简介、学习目标、适合人群最多50个字符' };
  }

  return { ok: true as const, payload };
}

async function submitRequestForm() {
  requestError.value = '';
  requestSuccess.value = '';
  const validated = validateRequestForm();
  if (!validated.ok) {
    requestError.value = validated.message;
    return;
  }

  requestSubmitting.value = true;
  try {
    await submitCourseRequest(validated.payload);
    requestSuccess.value = '提交成功，我们会尽快评估并安排课程补充。';
    resetRequestForm();
    window.setTimeout(() => {
      requestModalOpen.value = false;
    }, 900);
  } catch (error: any) {
    requestError.value = error?.message || '提交失败，请稍后重试';
  } finally {
    requestSubmitting.value = false;
  }
}
</script>

<template>
  <WebShell active-menu="market">
    <div class="plaza-page mx-auto flex w-full max-w-[1440px] flex-col gap-5">
      <section class="plaza-header-grid">
        <div class="plaza-title-wrap">
          <h1 class="plaza-title">课程商店</h1>
          <p class="plaza-subtitle">按年级、场景与目标快速选课，今天就开始一段高质量英语练习。</p>
        </div>
        <div class="plaza-search-wrap">
          <label class="plaza-search">
            <Icon icon="solar:magnifer-linear" class="text-[1.2rem] text-[#6b7f9b]" />
            <input
              v-model="searchInput"
              type="text"
              placeholder="搜索课程名称、教材版本或学习场景"
              class="plaza-search-input"
              @keydown.enter.prevent="submitSearch"
            />
            <button
              v-if="searchInput"
              type="button"
              class="plaza-search-clear"
              aria-label="清空搜索"
              @click="clearSearch"
            >
              <Icon icon="solar:close-circle-linear" />
            </button>
          </label>
        </div>
      </section>

      <section class="plaza-notice">
        <div class="plaza-notice-left">
          <span class="plaza-notice-icon">
            <Icon icon="solar:lightbulb-linear" class="plaza-notice-icon__glyph" />
          </span>
          <div class="plaza-notice-copy">
            <p class="plaza-notice-title">小鸟英语课程持续上新</p>
            <p class="plaza-notice-desc">已覆盖教材同步、日常口语与考试场景；如果暂未找到目标课程，可提交需求，我们会优先补齐。</p>
          </div>
        </div>
        <button type="button" class="plaza-notice-btn" @click="openRequestModal">提交课程需求</button>
      </section>

      <section class="plaza-filter-row">
        <div class="min-w-0 flex-1">
          <div class="plaza-chip-row">
            <button
              type="button"
              class="plaza-chip"
              :class="selectedCategoryPath.length === 0 ? 'plaza-chip--active-strong' : 'plaza-chip--normal'"
              @click="resetCategorySelection"
            >
              全部
            </button>
            <button
              v-for="category in categoryLevels[0] || []"
              :key="category.publicId"
              type="button"
              class="plaza-chip"
              :class="selectedCategoryPath[0] === getCategoryKey(category) ? 'plaza-chip--active-strong' : 'plaza-chip--normal'"
              @click="toggleCategory(0, getCategoryKey(category))"
            >
              {{ category.name }}
            </button>
          </div>

          <div v-if="secondaryCategories.length" class="plaza-chip-row mt-3">
            <button
              type="button"
              class="plaza-chip"
              :class="selectedCategoryPath.length <= 1 ? 'plaza-chip--active-soft' : 'plaza-chip--normal-soft'"
              @click="resetSecondaryCategorySelection"
            >
              全部
            </button>
            <button
              v-for="category in secondaryCategories"
              :key="category.publicId"
              type="button"
              class="plaza-chip"
              :class="selectedCategoryPath[1] === getCategoryKey(category) ? 'plaza-chip--active-soft' : 'plaza-chip--normal-soft'"
              @click="toggleCategory(1, getCategoryKey(category))"
            >
              {{ category.name }}
            </button>
          </div>
        </div>

        <aside class="plaza-count">
          <p class="plaza-count-line">
            共找到 <strong>{{ total }}</strong> 门相关课程
          </p>
        </aside>
      </section>

      <section>
        <Transition name="view-fade" mode="out-in">
          <div
            v-if="loading"
            key="loading"
            class="flex min-h-[320px] items-center justify-center rounded-xl bg-transparent"
          >
            <div class="flex flex-col items-center gap-3 text-base-content/55">
              <span class="loading loading-dots loading-lg text-primary"></span>
              <span class="text-sm font-medium tracking-wide">正在加载课程广场...</span>
            </div>
          </div>

          <div v-else-if="courses.length" key="list" class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <article
              v-for="(course, idx) in courses"
              :key="course.publicId"
              class="group plaza-course-card"
              @click="openCourse(course.publicId)"
            >
              <figure
                class="relative aspect-[16/9] overflow-hidden rounded-t-[14px]"
                :class="course.coverUrl ? ['bg-gradient-to-br', getTheme(idx)] : ''"
              >
                <img
                  v-if="course.coverUrl"
                  :src="course.coverUrl"
                  :alt="course.title"
                  class="absolute inset-0 h-full w-full object-cover"
                />
                <CourseAutoCover
                  v-if="!course.coverUrl"
                  :title="course.title"
                  :category-key="course.categoryPublicId"
                />
              </figure>
              <div class="px-4 pb-4 pt-3">
                <div class="mb-3 flex items-center justify-end text-[13px]">
                  <span class="inline-flex items-center gap-1 text-[#6e7f97]">
                    <Icon icon="solar:users-group-rounded-linear" />
                    {{ formatCount(getLearnerCount(course, idx)) }}人已加入
                  </span>
                </div>
                <h2 class="line-clamp-2 text-[16px] font-medium leading-[1.35] tracking-[-0.02em] text-[#2a2f3a]">
                  {{ course.title }}
                </h2>
              </div>
            </article>
          </div>

          <div v-else key="empty" class="hero rounded-xl bg-transparent py-20 shadow-none">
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

      <nav v-if="!loading && totalPages > 1" class="plaza-pagination" aria-label="课程分页">
        <button type="button" class="plaza-page-btn" :disabled="page <= 1" @click="goPage(page - 1)">
          <Icon icon="solar:alt-arrow-left-linear" />
          上一页
        </button>
        <button
          v-for="item in paginationItems"
          :key="item"
          type="button"
          class="plaza-page-num"
          :class="{ 'plaza-page-num--active': item === page }"
          @click="goPage(item)"
        >
          {{ item }}
        </button>
        <button type="button" class="plaza-page-btn" :disabled="page >= totalPages" @click="goPage(page + 1)">
          下一页
          <Icon icon="solar:alt-arrow-right-linear" />
        </button>
      </nav>

      <div v-if="requestModalOpen" class="modal modal-open z-[160]">
        <div class="modal-box plaza-request-modal">
          <div class="plaza-request-head">
            <h3>提交课程需求</h3>
            <p>请填写课程信息，我们会优先评估并补充课程。</p>
          </div>
          <form class="plaza-request-form" @submit.prevent="submitRequestForm">
            <label class="plaza-request-field">
              <span><em class="plaza-required-star">*</em>课程名称</span>
              <input v-model.trim="requestForm.courseName" type="text" maxlength="100" placeholder="例如：新概念英语第一册精讲" />
            </label>
            <label class="plaza-request-field">
              <span><em class="plaza-required-star">*</em>课程资料网盘链接</span>
              <input v-model.trim="requestForm.resourceLink" type="url" maxlength="500" placeholder="https://..." />
            </label>
            <label class="plaza-request-field">
              <span><em class="plaza-required-star">*</em>课程简介（最多50字）</span>
              <textarea v-model.trim="requestForm.courseSummary" maxlength="50" rows="2" placeholder="课程主要内容与特点"></textarea>
            </label>
            <label class="plaza-request-field">
              <span><em class="plaza-required-star">*</em>学习目标（最多50字）</span>
              <textarea v-model.trim="requestForm.learningGoals" maxlength="50" rows="2" placeholder="学习后希望达成的能力"></textarea>
            </label>
            <label class="plaza-request-field">
              <span><em class="plaza-required-star">*</em>适合人群（最多50字）</span>
              <textarea v-model.trim="requestForm.targetAudience" maxlength="50" rows="2" placeholder="如：初中生、口语进阶学习者"></textarea>
            </label>
            <p v-if="requestError" class="plaza-request-error">{{ requestError }}</p>
            <p v-if="requestSuccess" class="plaza-request-success">{{ requestSuccess }}</p>
            <div class="plaza-request-actions">
              <button type="button" class="btn btn-ghost" :disabled="requestSubmitting" @click="closeRequestModal">取消</button>
              <button type="submit" class="btn btn-primary" :disabled="requestSubmitting">
                {{ requestSubmitting ? '提交中...' : '提交课程需求' }}
              </button>
            </div>
          </form>
        </div>
        <button type="button" class="modal-backdrop" :disabled="requestSubmitting" @click="closeRequestModal">关闭</button>
      </div>
    </div>
  </WebShell>
</template>

<style scoped>
.plaza-page {
  border-radius: 0;
  background: transparent;
  padding: 22px;
}

.plaza-header-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(260px, 420px);
  align-items: start;
  gap: 18px;
}

.plaza-title {
  margin: 0;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.03em;
  color: #2c313d;
}

.plaza-subtitle {
  margin-top: 8px;
  font-size: 16px;
  line-height: 1.65;
  color: #72829a;
}

.plaza-search-wrap {
  display: flex;
  justify-content: flex-end;
}

.plaza-search {
  display: inline-flex;
  width: min(100%, 420px);
  align-items: center;
  gap: 10px;
  border-radius: 14px;
  background: #f2f4f9;
  border: 1px solid #dde3ee;
  padding: 12px 16px;
}

.plaza-search-input {
  width: 100%;
  border: 0;
  background: transparent;
  font-size: 20px;
  color: #2f3642;
  outline: none;
}

.plaza-search-input::placeholder {
  color: #97a4b8;
}

.plaza-notice {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  border-radius: 14px;
  background: #eaf2ff;
  border: 1px solid #d3e2ff;
  padding: 14px 16px;
}

.plaza-notice-left {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}

.plaza-notice-copy {
  min-width: 0;
}

.plaza-notice-title {
  margin: 1px 0 0;
  font-size: 15px;
  font-weight: 700;
  color: #254c9a;
}

.plaza-notice-desc {
  margin: 4px 0 0;
  font-size: 14px;
  line-height: 1.6;
  color: #4163a8;
}

.plaza-notice-copy p {
  margin: 0;
}

.plaza-notice-icon {
  display: inline-flex;
  height: 44px;
  width: 44px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: radial-gradient(circle at 30% 30%, #fffdf2 0%, #fff6c9 62%, #ffefad 100%);
  border: 1px solid #f3dc8c;
  box-shadow:
    0 0 0 3px rgba(255, 214, 102, 0.2),
    0 0 14px rgba(255, 194, 64, 0.35);
}

.plaza-notice-icon__glyph {
  font-size: 22px;
  color: #d99600;
  filter: drop-shadow(0 0 4px rgba(255, 174, 0, 0.55));
}

.plaza-notice-btn {
  height: 36px;
  flex-shrink: 0;
  border-radius: 999px;
  border: 1px solid #c4d7ff;
  background: #f7faff;
  padding: 0 14px;
  color: #2f63dd;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.plaza-notice-btn:hover {
  background: #eef4ff;
}

.plaza-filter-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.plaza-chip-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.plaza-chip {
  display: inline-flex;
  height: 40px;
  align-items: center;
  border-radius: 12px;
  border: 1px solid transparent;
  padding: 0 18px;
  font-size: 17px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.plaza-chip--normal {
  background: #f1f3f8;
  border-color: #dde2ec;
  color: #4f5e75;
}

.plaza-chip--normal:hover {
  background: #ffffff;
}

.plaza-chip--active-strong {
  background: #0f0f11;
  color: #ffffff;
  border-color: #0f0f11;
}

.plaza-chip--normal-soft {
  background: #f4f6fa;
  border-color: #dfe4ee;
  color: #5f6f86;
  border-radius: 999px;
  height: 38px;
}

.plaza-chip--normal-soft:hover {
  background: #ffffff;
}

.plaza-chip--active-soft {
  background: #2f63dd;
  border-color: #2f63dd;
  color: #ffffff;
  border-radius: 999px;
  height: 38px;
}

.plaza-count {
  min-width: 112px;
  color: #2f3a49;
  text-align: right;
  padding-top: 4px;
}

.plaza-count-line {
  margin: 0;
  white-space: nowrap;
  font-size: 18px;
  line-height: 1.5;
}

.plaza-count-line strong {
  color: #2f63dd;
  font-size: 28px;
  font-weight: 800;
  margin: 0 4px;
}

.plaza-course-card {
  display: flex;
  cursor: pointer;
  flex-direction: column;
  overflow: hidden;
  border-radius: 14px;
  background: #ffffff;
  box-shadow: none;
  transition: transform 0.22s ease, box-shadow 0.22s ease;
}

.plaza-course-card:hover {
  transform: translateY(-2px);
  box-shadow:
    rgba(35, 57, 95, 0.1) 0px 8px 20px,
    rgba(35, 57, 95, 0.06) 0px 3px 8px;
}

.plaza-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 4px 0 2px;
}

.plaza-page-btn,
.plaza-page-num {
  display: inline-flex;
  height: 38px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 10px;
  background: #ffffff;
  color: #4f5e75;
  font-size: 14px;
  font-weight: 650;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease, transform 0.18s ease;
}

.plaza-page-btn {
  gap: 6px;
  padding: 0 14px;
}

.plaza-page-num {
  width: 38px;
}

.plaza-page-btn:hover:not(:disabled),
.plaza-page-num:hover {
  background: #eef4ff;
  color: #2f63dd;
}

.plaza-page-num--active {
  background: #2f63dd;
  color: #ffffff;
}

.plaza-page-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.plaza-request-modal {
  width: min(92vw, 560px);
  max-width: 560px;
  border-radius: 16px;
  border: 1px solid #e3e9f4;
  background: #ffffff;
  padding: 20px 22px;
  box-shadow:
    0 24px 48px rgba(21, 40, 78, 0.14),
    0 8px 20px rgba(21, 40, 78, 0.08);
}

.plaza-request-head h3 {
  margin: 0;
  font-size: 22px;
  line-height: 1.2;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #243347;
}

.plaza-request-head p {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.6;
  color: #637895;
}

.plaza-request-form {
  margin-top: 14px;
  display: grid;
  gap: 12px;
}

.plaza-request-field {
  display: grid;
  gap: 7px;
}

.plaza-request-field span {
  font-size: 13px;
  line-height: 1.4;
  font-weight: 700;
  color: #344d70;
}

.plaza-required-star {
  margin-right: 4px;
  color: #ef4444;
  font-style: normal;
}

.plaza-request-field input,
.plaza-request-field textarea {
  width: 100%;
  border: 1px solid #dbe4f1;
  border-radius: 10px;
  background: #f8fbff;
  padding: 10px 12px;
  font-size: 14px;
  line-height: 1.5;
  color: #22324a;
  outline: none;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
}

.plaza-request-field textarea {
  resize: vertical;
  min-height: 72px;
}

.plaza-request-field input:focus,
.plaza-request-field textarea:focus {
  border-color: #7fa8ff;
  background: #ffffff;
  box-shadow: 0 0 0 3px rgba(47, 99, 221, 0.14);
}

.plaza-request-field input::placeholder,
.plaza-request-field textarea::placeholder {
  color: #90a1ba;
}

.plaza-request-error,
.plaza-request-success {
  margin: 0;
  border-radius: 10px;
  padding: 9px 11px;
  font-size: 13px;
  line-height: 1.45;
}

.plaza-request-error {
  border: 1px solid #f7c9cb;
  background: #fff3f4;
  color: #bb3043;
}

.plaza-request-success {
  border: 1px solid #cdebd8;
  background: #f0faf4;
  color: #1f8a4c;
}

.plaza-request-actions {
  margin-top: 2px;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.view-fade-enter-active,
.view-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.view-fade-enter-from,
.view-fade-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

:global(:root[data-theme='dark'] .plaza-title) {
  color: var(--color-base-content);
}

:global(:root[data-theme='dark'] .plaza-subtitle) {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

:global(:root[data-theme='dark'] .plaza-search) {
  background: var(--color-base-100);
  border-color: color-mix(in srgb, var(--color-base-content) 12%, transparent);
}

:global(:root[data-theme='dark'] .plaza-search-input) {
  color: var(--color-base-content);
}

:global(:root[data-theme='dark'] .plaza-search-input::placeholder) {
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
}

:global(:root[data-theme='dark'] .plaza-notice) {
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  border-color: color-mix(in srgb, var(--color-primary) 22%, transparent);
}

:global(:root[data-theme='dark'] .plaza-notice-title) {
  color: color-mix(in srgb, var(--color-primary) 70%, var(--color-base-content) 30%);
}

:global(:root[data-theme='dark'] .plaza-notice-desc) {
  color: color-mix(in srgb, var(--color-base-content) 68%, transparent);
}

:global(:root[data-theme='dark'] .plaza-notice-btn) {
  background: var(--color-base-100);
  border-color: color-mix(in srgb, var(--color-primary) 24%, transparent);
  color: var(--color-primary);
}

:global(:root[data-theme='dark'] .plaza-notice-btn:hover) {
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
}

:global(:root[data-theme='dark'] .plaza-chip--normal) {
  background: var(--color-base-100);
  border-color: color-mix(in srgb, var(--color-base-content) 12%, transparent);
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}

:global(:root[data-theme='dark'] .plaza-chip--normal:hover) {
  background: var(--color-base-300);
}

:global(:root[data-theme='dark'] .plaza-chip--normal-soft) {
  background: var(--color-base-100);
  border-color: color-mix(in srgb, var(--color-base-content) 12%, transparent);
  color: color-mix(in srgb, var(--color-base-content) 68%, transparent);
}

:global(:root[data-theme='dark'] .plaza-chip--normal-soft:hover) {
  background: var(--color-base-300);
}

:global(:root[data-theme='dark'] .plaza-chip--active-strong) {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-primary-content);
}

:global(:root[data-theme='dark'] .plaza-chip--active-soft) {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-primary-content);
}

:global(:root[data-theme='dark'] .plaza-count) {
  color: color-mix(in srgb, var(--color-base-content) 78%, transparent);
}

:global(:root[data-theme='dark'] .plaza-count-line strong) {
  color: var(--color-primary);
}

:global(:root[data-theme='dark'] .plaza-course-card) {
  background: var(--color-base-100);
}

:global(:root[data-theme='dark'] .plaza-request-modal) {
  border-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  background: var(--color-base-100);
}

:global(:root[data-theme='dark'] .plaza-request-head h3) {
  color: var(--color-base-content);
}

:global(:root[data-theme='dark'] .plaza-request-head p) {
  color: color-mix(in srgb, var(--color-base-content) 66%, transparent);
}

:global(:root[data-theme='dark'] .plaza-request-field span) {
  color: color-mix(in srgb, var(--color-base-content) 82%, transparent);
}

:global(:root[data-theme='dark'] .plaza-required-star) {
  color: #f87171;
}

:global(:root[data-theme='dark'] .plaza-request-field input),
:global(:root[data-theme='dark'] .plaza-request-field textarea) {
  border-color: color-mix(in srgb, var(--color-base-content) 16%, transparent);
  background: var(--color-base-200);
  color: var(--color-base-content);
}

:global(:root[data-theme='dark'] .plaza-request-field input:focus),
:global(:root[data-theme='dark'] .plaza-request-field textarea:focus) {
  border-color: color-mix(in srgb, var(--color-primary) 62%, transparent);
  background: var(--color-base-100);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 22%, transparent);
}

:global(:root[data-theme='dark'] .plaza-request-field input::placeholder),
:global(:root[data-theme='dark'] .plaza-request-field textarea::placeholder) {
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
}

:global(:root[data-theme='dark'] .plaza-request-error) {
  border-color: color-mix(in srgb, #f87171 50%, transparent);
  background: color-mix(in srgb, #7f1d1d 34%, transparent);
  color: #fecaca;
}

:global(:root[data-theme='dark'] .plaza-request-success) {
  border-color: color-mix(in srgb, #34d399 44%, transparent);
  background: color-mix(in srgb, #064e3b 38%, transparent);
  color: #bbf7d0;
}

:global(:root[data-theme='dark'] .plaza-course-card:hover) {
  box-shadow:
    rgba(0, 0, 0, 0.3) 0px 10px 24px,
    rgba(0, 0, 0, 0.2) 0px 3px 8px;
}

:global(:root[data-theme='dark'] .plaza-course-card h2) {
  color: var(--color-base-content);
}

:global(:root[data-theme='dark'] .plaza-page-btn),
:global(:root[data-theme='dark'] .plaza-page-num) {
  background: var(--color-base-100);
  color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
}

:global(:root[data-theme='dark'] .plaza-page-btn:hover:not(:disabled)),
:global(:root[data-theme='dark'] .plaza-page-num:hover) {
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  color: var(--color-primary);
}

:global(:root[data-theme='dark'] .plaza-page-num--active) {
  background: var(--color-primary);
  color: var(--color-primary-content);
}

:global(:root[data-theme='dark'] .plaza-course-card .text-\[\#6e7f97\]) {
  color: color-mix(in srgb, var(--color-base-content) 56%, transparent);
}

:global(:root[data-theme='dark'] .plaza-course-card .bg-\[\#e9f6ee\]) {
  background: color-mix(in srgb, var(--color-success) 14%, var(--color-base-100));
  color: var(--color-success);
}

@media (max-width: 1280px) {
  .plaza-page {
    padding: 16px;
  }

  .plaza-title {
    font-size: 24px;
  }

  .plaza-subtitle {
    font-size: 15px;
  }

  .plaza-search-input,
  .plaza-notice-title,
  .plaza-notice-desc,
  .plaza-chip {
    font-size: 16px;
  }

  .plaza-count p {
    font-size: 16px;
  }

  .plaza-count strong {
    font-size: 32px;
  }
}

@media (max-width: 1024px) {
  .plaza-header-grid {
    grid-template-columns: 1fr;
  }

  .plaza-search-wrap {
    justify-content: flex-start;
  }

  .plaza-notice {
    flex-direction: column;
    align-items: flex-start;
  }

  .plaza-notice-desc {
    white-space: normal;
    overflow: visible;
  }

  .plaza-filter-row {
    flex-direction: column;
  }

  .plaza-count {
    text-align: left;
    padding-top: 0;
  }
}
</style>
