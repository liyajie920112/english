<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Icon } from '@iconify/vue';
import { catalogApi, studioApi } from '../api/studio';
import { resolveApiError } from '../api/http';
import type { Course, CourseCategory, StudioCourseDraft } from '../api/types';
import { useStudioAuth } from '../composables/useStudioAuth';

const router = useRouter();
const { currentUser, logoutUser } = useStudioAuth();

const loading = ref(true);
const drafts = ref<StudioCourseDraft[]>([]);
const categories = ref<CourseCategory[]>([]);
const courses = ref<Course[]>([]);
const errorMessage = ref('');
const toast = reactive({ visible: false, message: '', tone: 'success' as 'success' | 'error' });
const createModalOpen = ref(false);
const cloneModalOpen = ref(false);
const createLoading = ref(false);
const cloneLoading = ref(false);
const form = reactive({ title: '', description: '', categoryId: '' });
const cloneForm = reactive({ courseId: '' });

function showToast(message: string, tone: 'success' | 'error' = 'success') {
  toast.visible = true;
  toast.message = message;
  toast.tone = tone;
  window.setTimeout(() => {
    toast.visible = false;
  }, 2200);
}

const summary = computed(() => ({
  courseCount: drafts.value.length,
  chapterCount: drafts.value.reduce((sum, draft) => sum + (draft.chapterCount ?? draft.stats?.chapterCount ?? 0), 0),
  sentenceCount: drafts.value.reduce((sum, draft) => sum + (draft.sentenceCount ?? draft.stats?.sentenceCount ?? 0), 0),
}));

function formatTime(value?: string | null) {
  if (!value) return '刚刚创建';
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

async function loadData() {
  loading.value = true;
  errorMessage.value = '';
  try {
    const [draftList, categoryList, courseList] = await Promise.all([
      studioApi.listCourseDrafts(),
      catalogApi.listCategories(),
      catalogApi.listCourses(),
    ]);
    drafts.value = draftList;
    categories.value = categoryList;
    courses.value = courseList;
  } catch (error) {
    errorMessage.value = resolveApiError(error);
  } finally {
    loading.value = false;
  }
}

async function createDraft() {
  if (!form.title.trim() || createLoading.value) return;
  createLoading.value = true;
  try {
    const draft = await studioApi.createCourseDraft({
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      categoryId: form.categoryId ? Number(form.categoryId) : undefined,
    });
    createModalOpen.value = false;
    form.title = '';
    form.description = '';
    form.categoryId = '';
    showToast('草稿课程已创建');
    await router.push({ name: 'studio-editor', params: { draftCourseId: draft.id } });
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  } finally {
    createLoading.value = false;
  }
}

async function cloneDraft() {
  if (!cloneForm.courseId || cloneLoading.value) return;
  cloneLoading.value = true;
  try {
    const draft = await studioApi.cloneCourseDraft(Number(cloneForm.courseId));
    cloneModalOpen.value = false;
    cloneForm.courseId = '';
    showToast('已从正式课程创建草稿副本');
    await router.push({ name: 'studio-editor', params: { draftCourseId: draft.id } });
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  } finally {
    cloneLoading.value = false;
  }
}

async function removeDraft(id: number) {
  const confirmed = window.confirm('删除后，这份草稿课程会进入归档状态，确定继续吗？');
  if (!confirmed) return;
  try {
    await studioApi.removeCourseDraft(id);
    showToast('草稿课程已删除');
    await loadData();
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  }
}

onMounted(loadData);
</script>

<template>
  <div class="studio-shell">
    <div class="studio-panel overflow-hidden">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-base-300/60 px-6 py-5 md:px-8">
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.3em] text-base-content/35">Course intelligence workspace</p>
          <h1 class="studio-title mt-2">草稿课程总览</h1>
          <p class="studio-muted mt-3 max-w-3xl leading-7">
            我们把课程编辑拆成草稿工作区，再按课程整包发布到正式数据。这样导入、AI 分析和人工修订都能安心进行。
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <div class="rounded-2xl border border-base-300/70 bg-base-100 px-4 py-3 text-sm leading-6 text-base-content/62">
            <div class="font-semibold text-base-content">{{ currentUser?.name || '管理员' }}</div>
            <div>{{ currentUser?.email }}</div>
          </div>
          <button class="btn btn-ghost rounded-2xl" type="button" @click="logoutUser">退出</button>
          <button class="btn btn-outline rounded-2xl" type="button" @click="cloneModalOpen = true">从正式课程创建草稿</button>
          <button class="btn btn-primary rounded-2xl" type="button" @click="createModalOpen = true">新建草稿课程</button>
        </div>
      </div>

      <div class="grid gap-4 border-b border-base-300/60 bg-base-200/35 px-6 py-5 md:grid-cols-3 md:px-8">
        <div class="studio-subpanel p-4">
          <p class="text-sm text-base-content/52">草稿课程</p>
          <p class="mt-2 text-3xl font-black text-base-content">{{ summary.courseCount }}</p>
        </div>
        <div class="studio-subpanel p-4">
          <p class="text-sm text-base-content/52">草稿章节</p>
          <p class="mt-2 text-3xl font-black text-base-content">{{ summary.chapterCount }}</p>
        </div>
        <div class="studio-subpanel p-4">
          <p class="text-sm text-base-content/52">草稿句子</p>
          <p class="mt-2 text-3xl font-black text-base-content">{{ summary.sentenceCount }}</p>
        </div>
      </div>

      <div class="px-6 py-6 md:px-8">
        <div v-if="errorMessage" class="alert alert-error mb-5 rounded-2xl text-sm">
          <Icon icon="solar:danger-circle-bold" class="text-lg" />
          <span>{{ errorMessage }}</span>
        </div>

        <div v-if="loading" class="flex h-[360px] items-center justify-center">
          <span class="loading loading-spinner loading-lg text-primary" />
        </div>

        <div v-else-if="!drafts.length" class="studio-subpanel flex h-[360px] flex-col items-center justify-center gap-4 text-center">
          <div class="flex h-16 w-16 items-center justify-center rounded-[1.4rem] bg-primary/12 text-primary">
            <Icon icon="solar:book-bookmark-bold" class="text-4xl" />
          </div>
          <div>
            <h2 class="text-2xl font-black text-base-content">还没有草稿课程</h2>
            <p class="studio-muted mt-2 max-w-md leading-7">
              从正式课程拉一份副本，或者直接新建空白草稿，就能开始做拆句、知识点解析和批量导入。
            </p>
          </div>
          <div class="flex gap-3">
            <button class="btn btn-outline rounded-2xl" type="button" @click="cloneModalOpen = true">从正式课程创建</button>
            <button class="btn btn-primary rounded-2xl" type="button" @click="createModalOpen = true">新建草稿课程</button>
          </div>
        </div>

        <div v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          <article v-for="draft in drafts" :key="draft.id" class="studio-subpanel group p-5 transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg">
            <div class="flex items-start justify-between gap-4">
              <div class="flex min-w-0 items-center gap-3">
                <div class="flex h-14 w-14 items-center justify-center rounded-[1.2rem] bg-primary/10 text-primary">
                  <img v-if="draft.coverUrl" :src="draft.coverUrl" :alt="draft.title" class="h-full w-full rounded-[1.2rem] object-cover" />
                  <Icon v-else icon="solar:book-bookmark-bold" class="text-3xl" />
                </div>
                <div class="min-w-0">
                  <h2 class="truncate text-lg font-black text-base-content">{{ draft.title }}</h2>
                  <p class="mt-1 text-xs text-base-content/45">{{ draft.category?.name || '未分类' }}</p>
                </div>
              </div>
              <div class="badge badge-outline rounded-full px-3 py-3 text-xs font-semibold" :class="draft.status === 'published' ? 'border-success/40 text-success' : 'border-primary/35 text-primary'">
                {{ draft.status === 'published' ? '已发布' : '草稿中' }}
              </div>
            </div>

            <p class="mt-4 line-clamp-3 min-h-[66px] text-sm leading-6 text-base-content/58">
              {{ draft.description || '这份草稿还没有填写课程描述。你可以先导入中英对照内容，再逐句做 AI 拆句和知识点解析。' }}
            </p>

            <div class="mt-5 flex flex-wrap gap-2 text-xs text-base-content/48">
              <span class="rounded-full bg-base-200 px-3 py-2">{{ draft.chapterCount ?? draft.stats?.chapterCount ?? 0 }} 章</span>
              <span class="rounded-full bg-base-200 px-3 py-2">{{ draft.sentenceCount ?? draft.stats?.sentenceCount ?? 0 }} 句</span>
              <span class="rounded-full bg-base-200 px-3 py-2">{{ draft.storyCount ?? draft.stats?.storyCount ?? 0 }} 个故事</span>
            </div>

            <div class="mt-6 flex items-center justify-between gap-3">
              <p class="text-xs text-base-content/42">上次编辑 {{ formatTime(draft.updatedAt) }}</p>
              <div class="flex items-center gap-2">
                <button class="btn btn-ghost btn-sm rounded-xl" type="button" @click.stop="removeDraft(draft.id)">删除</button>
                <button class="btn btn-primary btn-sm rounded-xl" type="button" @click="router.push({ name: 'studio-editor', params: { draftCourseId: draft.id } })">
                  继续编辑
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>

    <div v-if="createModalOpen" class="modal modal-open">
      <div class="modal-box max-w-xl rounded-[1.6rem]">
        <h3 class="text-2xl font-black text-base-content">新建草稿课程</h3>
        <p class="studio-muted mt-2">先建立课程草稿，我们再在里面逐章导入和智能分析。</p>
        <div class="mt-6 space-y-4">
          <label class="form-control gap-2">
            <span class="label-text font-semibold">课程标题</span>
            <input v-model="form.title" class="input input-bordered rounded-2xl" type="text" placeholder="例如：PEP 三年级上册 Unit 1" />
          </label>
          <label class="form-control gap-2">
            <span class="label-text font-semibold">课程描述</span>
            <textarea v-model="form.description" class="textarea textarea-bordered min-h-[120px] rounded-2xl" placeholder="这门草稿课程主要服务哪部分教材或练习任务？" />
          </label>
          <label class="form-control gap-2">
            <span class="label-text font-semibold">课程分类</span>
            <select v-model="form.categoryId" class="select select-bordered rounded-2xl">
              <option value="">暂不设置</option>
              <option v-for="category in categories" :key="category.id" :value="String(category.id)">{{ category.name }}</option>
            </select>
          </label>
        </div>
        <div class="modal-action">
          <button class="btn btn-ghost rounded-2xl" type="button" @click="createModalOpen = false">取消</button>
          <button class="btn btn-primary rounded-2xl" type="button" :class="{ 'btn-disabled': createLoading }" @click="createDraft">
            {{ createLoading ? '创建中...' : '创建草稿课程' }}
          </button>
        </div>
      </div>
      <form class="modal-backdrop" method="dialog">
        <button type="button" @click="createModalOpen = false">close</button>
      </form>
    </div>

    <div v-if="cloneModalOpen" class="modal modal-open">
      <div class="modal-box max-w-xl rounded-[1.6rem]">
        <h3 class="text-2xl font-black text-base-content">从正式课程创建草稿</h3>
        <p class="studio-muted mt-2">我们会把课程、章节和句子复制到草稿层，后续编辑都不会直接影响正式课程。</p>
        <div class="mt-6 space-y-4">
          <label class="form-control gap-2">
            <span class="label-text font-semibold">选择正式课程</span>
            <select v-model="cloneForm.courseId" class="select select-bordered rounded-2xl">
              <option value="">请选择</option>
              <option v-for="course in courses" :key="course.id" :value="String(course.id)">{{ course.title }}</option>
            </select>
          </label>
        </div>
        <div class="modal-action">
          <button class="btn btn-ghost rounded-2xl" type="button" @click="cloneModalOpen = false">取消</button>
          <button class="btn btn-primary rounded-2xl" type="button" :class="{ 'btn-disabled': cloneLoading }" @click="cloneDraft">
            {{ cloneLoading ? '生成中...' : '创建草稿副本' }}
          </button>
        </div>
      </div>
      <form class="modal-backdrop" method="dialog">
        <button type="button" @click="cloneModalOpen = false">close</button>
      </form>
    </div>

    <div v-if="toast.visible" class="toast toast-top toast-end z-[100]">
      <div class="alert rounded-2xl" :class="toast.tone === 'success' ? 'alert-success' : 'alert-error'">
        <span>{{ toast.message }}</span>
      </div>
    </div>
  </div>
</template>
