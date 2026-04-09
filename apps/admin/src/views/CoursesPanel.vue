<script setup lang="ts">
import { createCourseSchema, updateCourseSchema } from '@english/schemas';
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, nextTick, onMounted, ref } from 'vue';
import { aiApi, courseApi, courseCategoryApi, storageApi } from '../api/content';
import { resolveApiError } from '../api/http';
import type { Course, CourseCategory } from '../api/types';
import VForm from '../components/form/VForm.vue';
import VInput from '../components/form/VInput.vue';
import VSelect from '../components/form/VSelect.vue';

interface FormExpose {
  submit: <T = Record<string, unknown>>() => Promise<T>;
  reset: (values?: Record<string, unknown>) => void;
  setFieldValue: (name: string, value: unknown) => void;
  values: Record<string, unknown>;
}

const loading = ref(false);
const courses = ref<Course[]>([]);
const categories = ref<CourseCategory[]>([]);
const createDialogVisible = ref(false);
const editDialogVisible = ref(false);
const editingId = ref<number | null>(null);
const createFormRef = ref<FormExpose | null>(null);
const editFormRef = ref<FormExpose | null>(null);
const createCoverInputRef = ref<HTMLInputElement | null>(null);
const editCoverInputRef = ref<HTMLInputElement | null>(null);
const createUploading = ref(false);
const editUploading = ref(false);
const createGeneratingCover = ref(false);
const editGeneratingCover = ref(false);
const createCoverPreview = ref('');
const editCoverPreview = ref('');
const editInitialValues = ref<{ title: string; description: string; coverKey: string; categoryId: number | null }>({
  title: '',
  description: '',
  coverKey: '',
  categoryId: null,
});

const flatCategoryOptions = computed(() => {
  const output: Array<{ id: number; label: string }> = [];
  const walk = (nodes: CourseCategory[], prefix = '') => {
    nodes.forEach((node) => {
      const label = prefix ? `${prefix} / ${node.name}` : node.name;
      output.push({ id: node.id, label });
      if (node.children?.length) walk(node.children, label);
    });
  };
  walk(categories.value);
  return output;
});

const categoryOptions = computed(() =>
  flatCategoryOptions.value.map((item) => ({ label: item.label, value: item.id })),
);

async function load() {
  loading.value = true;
  try {
    const [courseList, categoryTree] = await Promise.all([courseApi.list(), courseCategoryApi.tree()]);
    courses.value = courseList;
    categories.value = categoryTree;
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  createFormRef.value?.reset({ title: '', description: '', coverKey: '', categoryId: null });
  createCoverPreview.value = '';
  createDialogVisible.value = true;
}

async function submitCreate() {
  if (!createFormRef.value) return;
  try {
    const values = await createFormRef.value.submit<{
      title: string;
      description?: string;
      coverKey?: string;
      categoryId?: number | null;
    }>();
    await courseApi.create(values);
    ElMessage.success('课程创建成功');
    createDialogVisible.value = false;
    await load();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

async function openEdit(row: Course) {
  editingId.value = row.id;
  editInitialValues.value = {
    title: row.title,
    description: row.description || '',
    coverKey: row.coverKey || '',
    categoryId: row.categoryId ?? null,
  };
  editCoverPreview.value = row.coverUrl || '';
  editDialogVisible.value = true;
  await nextTick();
  editFormRef.value?.reset(editInitialValues.value);
}

async function submitEdit() {
  if (!editFormRef.value || !editingId.value) return;
  try {
    const values = await editFormRef.value.submit<{
      title?: string;
      description?: string;
      coverKey?: string;
      categoryId?: number | null;
    }>();
    await courseApi.update(editingId.value, values);
    ElMessage.success('课程更新成功');
    editDialogVisible.value = false;
    await load();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

async function removeCourse(row: Course) {
  try {
    await ElMessageBox.confirm(`确认删除课程「${row.title}」吗？`, '删除确认', {
      type: 'warning',
    });
    await courseApi.remove(row.id);
    ElMessage.success('课程删除成功');
    await load();
  } catch (error) {
    if (error === 'cancel' || (error instanceof Error && error.message === 'cancel')) return;
    ElMessage.error(resolveApiError(error));
  }
}

function pickCover(target: 'create' | 'edit') {
  if (target === 'create') {
    createCoverInputRef.value?.click();
    return;
  }

  editCoverInputRef.value?.click();
}

function getCategoryNameById(categoryId: number | null | undefined) {
  if (!categoryId) return undefined;
  return flatCategoryOptions.value.find((item) => item.id === categoryId)?.label;
}

async function generateAiCover(target: 'create' | 'edit') {
  const isCreate = target === 'create';
  const formRef = isCreate ? createFormRef.value : editFormRef.value;
  if (!formRef) return;

  const title = String(formRef.values?.title ?? '').trim();
  const description = String(formRef.values?.description ?? '').trim();
  const categoryIdRaw = formRef.values?.categoryId;
  const categoryId = typeof categoryIdRaw === 'number' ? categoryIdRaw : null;
  const categoryName = getCategoryNameById(categoryId);

  if (!title) {
    ElMessage.warning('请先填写课程标题，再生成封面');
    return;
  }

  if (isCreate) createGeneratingCover.value = true;
  else editGeneratingCover.value = true;

  try {
    const result = await aiApi.generateCourseCover({
      title,
      categoryName,
      description: description || undefined,
      size: '960x1280',
      persistToStorage: true,
      watermarkEnabled: false,
    });

    if (result.coverKey) {
      formRef.setFieldValue('coverKey', result.coverKey);
    }

    const previewUrl = result.coverUrl || result.imageUrl;
    if (isCreate) createCoverPreview.value = previewUrl || '';
    else editCoverPreview.value = previewUrl || '';

    if (!result.coverKey) {
      ElMessage.warning(result.notice || '封面已生成，但未回填 COS key，请重试或手动上传');
      return;
    }

    if (result.notice) {
      ElMessage.warning(`封面已生成：${result.notice}`);
    } else {
      ElMessage.success('AI 封面生成成功（3:4，960×1280）');
    }
  } catch (error) {
    ElMessage.error(resolveApiError(error));
  } finally {
    if (isCreate) createGeneratingCover.value = false;
    else editGeneratingCover.value = false;
  }
}

async function handleCoverChange(event: Event, target: 'create' | 'edit') {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (!file) return;

  const isCreate = target === 'create';
  const formRef = isCreate ? createFormRef.value : editFormRef.value;
  if (!formRef) return;

  if (isCreate) createUploading.value = true;
  else editUploading.value = true;

  try {
    const uploaded = await storageApi.upload(file, 'course-covers');
    formRef.setFieldValue('coverKey', uploaded.key);
    if (isCreate) {
      createCoverPreview.value = uploaded.url;
    } else {
      editCoverPreview.value = uploaded.url;
    }
    ElMessage.success('封面上传成功');
  } catch (error) {
    ElMessage.error(resolveApiError(error));
  } finally {
    if (input) input.value = '';
    if (isCreate) createUploading.value = false;
    else editUploading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <section class="table-page">
    <header class="table-header">
      <el-button type="primary" @click="openCreate">新增课程</el-button>
    </header>

    <el-table :data="courses" v-loading="loading" border class="admin-table">
      <el-table-column type="index" label="序号" width="80" fixed="left" />
      <el-table-column prop="title" label="课程标题" min-width="220" />
      <el-table-column label="分类" min-width="240">
        <template #default="{ row }">
          {{ row.category?.name || '未分类' }}
        </template>
      </el-table-column>
      <el-table-column prop="description" label="课程描述" min-width="280" />
      <el-table-column label="操作" width="220" fixed="right">
        <template #default="{ row }">
          <el-button size="small" type="primary" plain @click="openEdit(row)">编辑</el-button>
          <el-button size="small" type="danger" plain @click="removeCourse(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="createDialogVisible" title="新增课程" width="560px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm
        ref="createFormRef"
        :schema="createCourseSchema"
        :initial-values="{ title: '', description: '', coverKey: '', categoryId: null }"
      >
        <VInput name="title" label="课程标题" placeholder="请输入课程标题" required />
        <VInput name="description" label="课程描述" type="textarea" placeholder="请输入课程描述" :rows="3" />
        <el-form-item label="课程封面">
          <div class="flex w-full flex-col gap-3">
            <div
              class="flex h-40 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50"
            >
              <img v-if="createCoverPreview" :src="createCoverPreview" alt="课程封面预览" class="h-full w-full object-cover" />
              <span v-else class="text-sm text-slate-400">上传后在这里预览课程封面</span>
            </div>
            <div class="flex items-center gap-3">
              <el-button :loading="createUploading" @click="pickCover('create')">上传到 COS</el-button>
              <input ref="createCoverInputRef" type="file" accept="image/*" class="hidden" @change="handleCoverChange($event, 'create')" />
            </div>
            <div class="flex items-center gap-3">
              <el-button type="primary" plain :loading="createGeneratingCover" @click="generateAiCover('create')">
                AI 生成封面
              </el-button>
              <span class="text-xs text-slate-500">固定比例 3:4（960 × 1280）</span>
            </div>
          </div>
        </el-form-item>
        <VSelect name="categoryId" label="课程分类" placeholder="可选分类" :options="categoryOptions" clearable />
      </VForm>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editDialogVisible" title="编辑课程" width="560px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm
        ref="editFormRef"
        :schema="updateCourseSchema"
        :initial-values="editInitialValues"
      >
        <VInput name="title" label="课程标题" placeholder="请输入课程标题" required />
        <VInput name="description" label="课程描述" type="textarea" placeholder="请输入课程描述" :rows="3" />
        <el-form-item label="课程封面">
          <div class="flex w-full flex-col gap-3">
            <div
              class="flex h-40 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50"
            >
              <img v-if="editCoverPreview" :src="editCoverPreview" alt="课程封面预览" class="h-full w-full object-cover" />
              <span v-else class="text-sm text-slate-400">上传后在这里预览课程封面</span>
            </div>
            <div class="flex items-center gap-3">
              <el-button :loading="editUploading" @click="pickCover('edit')">上传到 COS</el-button>
              <input ref="editCoverInputRef" type="file" accept="image/*" class="hidden" @change="handleCoverChange($event, 'edit')" />
            </div>
            <div class="flex items-center gap-3">
              <el-button type="primary" plain :loading="editGeneratingCover" @click="generateAiCover('edit')">
                AI 生成封面
              </el-button>
              <span class="text-xs text-slate-500">固定比例 3:4（960 × 1280）</span>
            </div>
          </div>
        </el-form-item>
        <VSelect name="categoryId" label="课程分类" placeholder="可选分类" :options="categoryOptions" clearable />
      </VForm>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEdit">更新</el-button>
      </template>
    </el-dialog>
  </section>
</template>
