<script setup lang="ts">
import { createCourseSchema, updateCourseSchema } from '@english/schemas';
import { Delete, EditPen, FolderAdd, Plus } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { courseApi, courseCategoryApi, storageApi } from '../../api/content';
import { resolveApiError } from '../../api/http';
import type { Course, CourseCategory } from '../../api/types';
import CourseStudioShell from '../../components/course-studio/CourseStudioShell.vue';
import VForm from '../../components/form/VForm.vue';
import VInput from '../../components/form/VInput.vue';
import VSelect from '../../components/form/VSelect.vue';

interface FormExpose {
  submit: <T = Record<string, unknown>>() => Promise<T>;
  reset: (values?: Record<string, unknown>) => void;
  setFieldValue: (name: string, value: unknown) => void;
}

const router = useRouter();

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

const categoryOptions = computed(() => flatCategoryOptions.value.map((item) => ({ label: item.label, value: item.id })));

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
  createDialogVisible.value = true;
  createCoverPreview.value = '';
  nextTick(() => {
    createFormRef.value?.reset({ title: '', description: '', coverKey: '', categoryId: null });
  });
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
    ElMessage.error(resolveApiError(error));
  }
}

async function openEdit(course: Course) {
  editingId.value = course.id;
  editInitialValues.value = {
    title: course.title,
    description: course.description || '',
    coverKey: course.coverKey || '',
    categoryId: course.categoryId ?? null,
  };
  editCoverPreview.value = course.coverUrl || '';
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
    ElMessage.error(resolveApiError(error));
  }
}

async function removeCourse(course: Course) {
  try {
    await ElMessageBox.confirm(`确认删除课程「${course.title}」吗？`, '删除确认', { type: 'warning' });
    await courseApi.remove(course.id);
    ElMessage.success('课程删除成功');
    await load();
  } catch (error) {
    if (error === 'cancel' || (error instanceof Error && error.message === 'cancel')) return;
    ElMessage.error(resolveApiError(error));
  }
}

function openCourse(courseId: number) {
  router.push({ name: 'course-studio-course', params: { courseId } });
}

function pickCover(target: 'create' | 'edit') {
  if (target === 'create') {
    createCoverInputRef.value?.click();
    return;
  }

  editCoverInputRef.value?.click();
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
    if (isCreate) createCoverPreview.value = uploaded.url;
    else editCoverPreview.value = uploaded.url;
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
  <CourseStudioShell
    eyebrow="Course Studio"
    title="课程一体化"
    description="像整理文档一样先搭课程，再进入章节和句子。"
    sidebarless
  >
    <template #toolbar>
      <div class="stage-toolbar__meta">
        <span class="stage-pill">课程工作台</span>
        <h3>课程总览</h3>
        <p>当前共 {{ courses.length }} 门课程，点击卡片进入章节。</p>
      </div>
      <el-button type="primary" :icon="FolderAdd" @click="openCreate">创建课程</el-button>
    </template>

    <div v-if="loading" class="studio-grid__loading">
      <el-skeleton animated :rows="10" />
    </div>
    <div v-else-if="!courses.length" class="empty-stage">
      <span class="empty-stage__eyebrow">课程创作起点</span>
      <h3>先搭一门课程，再往下放章节和句子。</h3>
      <p>这里更像一份内容工作区，不是传统表格后台。</p>
      <el-button type="primary" size="large" :icon="Plus" @click="openCreate">新建第一门课程</el-button>
    </div>
    <div v-else class="studio-grid">
      <article v-for="course in courses" :key="course.id" class="course-card">
        <div class="course-card__hero" @click="openCourse(course.id)">
          <img v-if="course.coverUrl" :src="course.coverUrl" :alt="course.title" class="course-card__cover" />
          <div v-else class="course-card__cover course-card__cover--placeholder">{{ course.title.slice(0, 1) }}</div>
          <div class="course-card__body">
            <div class="course-card__head">
              <h3 :title="course.title">{{ course.title }}</h3>
              <span class="course-card__tag">{{ course.category?.name || '未分类' }}</span>
            </div>
            <div class="course-card__summary">
              <p :title="course.description || '还没有课程描述。'">
                {{ course.description || '还没有课程描述。' }}
              </p>
            </div>
          </div>
        </div>
        <div class="course-card__footer">
          <div class="card-actions">
            <el-button text :icon="EditPen" @click="openEdit(course)">编辑</el-button>
            <el-button text type="danger" :icon="Delete" @click="removeCourse(course)">删除</el-button>
          </div>
          <el-button type="primary" plain @click="openCourse(course.id)">进入章节</el-button>
        </div>
      </article>
    </div>

    <el-dialog v-model="createDialogVisible" title="新建课程" width="620px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm
        ref="createFormRef"
        :schema="createCourseSchema"
        :initial-values="{ title: '', description: '', coverKey: '', categoryId: null }"
      >
        <VInput name="title" label="课程标题" placeholder="例如：人教PEP英语三年级上册" required />
        <VInput name="description" label="课程描述" type="textarea" placeholder="描述这门课程适合谁、覆盖什么内容。" :rows="4" />
        <el-form-item label="课程封面">
          <div class="cover-upload">
            <div class="cover-upload__preview">
              <img v-if="createCoverPreview" :src="createCoverPreview" alt="课程封面预览" />
              <span v-else>上传后在这里预览封面</span>
            </div>
            <div class="cover-upload__actions">
              <input ref="createCoverInputRef" type="file" class="hidden" accept="image/*" @change="handleCoverChange($event, 'create')" />
              <el-button :loading="createUploading" @click="pickCover('create')">上传到 COS</el-button>
            </div>
          </div>
        </el-form-item>
        <VSelect name="categoryId" label="所属分类" :options="categoryOptions" placeholder="可选，便于后续归类" />
      </VForm>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">保存课程</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editDialogVisible" title="编辑课程" width="620px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm ref="editFormRef" :schema="updateCourseSchema" :initial-values="editInitialValues">
        <VInput name="title" label="课程标题" placeholder="例如：人教PEP英语三年级上册" required />
        <VInput name="description" label="课程描述" type="textarea" placeholder="描述这门课程适合谁、覆盖什么内容。" :rows="4" />
        <el-form-item label="课程封面">
          <div class="cover-upload">
            <div class="cover-upload__preview">
              <img v-if="editCoverPreview" :src="editCoverPreview" alt="课程封面预览" />
              <span v-else>上传后在这里预览封面</span>
            </div>
            <div class="cover-upload__actions">
              <input ref="editCoverInputRef" type="file" class="hidden" accept="image/*" @change="handleCoverChange($event, 'edit')" />
              <el-button :loading="editUploading" @click="pickCover('edit')">上传到 COS</el-button>
            </div>
          </div>
        </el-form-item>
        <VSelect name="categoryId" label="所属分类" :options="categoryOptions" placeholder="可选，便于后续归类" />
      </VForm>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEdit">更新课程</el-button>
      </template>
    </el-dialog>
  </CourseStudioShell>
</template>

<style scoped>
.studio-nav-card__content h3,
.stage-toolbar__meta h3,
.empty-stage h3,
.course-card__body h3 {
  margin: 0;
}

.stage-toolbar__meta p {
  margin: 6px 0 0;
  color: #6b7280;
  font-size: 13px;
}

.stage-toolbar__meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stage-pill,
.course-card__tag,
.empty-stage__eyebrow {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  border-radius: 999px;
  padding: 3px 10px;
  background: #f3f4f6;
  color: #4b5563;
  font-size: 12px;
  font-weight: 600;
}

.studio-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.course-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 168px;
  border-radius: 12px;
  background: #fff;
  border: 1px solid #e5e7eb;
  overflow: hidden;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.course-card:hover {
  background: #fafafa;
  border-color: #d1d5db;
}

.course-card__hero {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  padding: 12px;
  cursor: pointer;
  flex: 1;
}

.course-card__cover {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
}

.course-card__cover--placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f3f4f6;
  font-size: 18px;
  font-weight: 800;
  color: #4b5563;
}

.course-card__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 10px;
  min-height: 0;
}

.course-card__head {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 8px;
}

.course-card__body h3 {
  overflow: hidden;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.course-card__summary {
  flex: 1;
  min-height: 0;
}

.course-card__body p {
  margin: 0;
  display: -webkit-box;
  color: #6b7280;
  font-size: 12px;
  line-height: 1.55;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.course-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 12px 12px;
  border-top: 1px solid #f3f4f6;
  background: #fff;
}

.card-actions {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 2px;
}

.empty-stage {
  display: flex;
  min-height: 360px;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 12px;
  padding: 36px;
  border-radius: 16px;
  background: #fff;
  border: 1px dashed #d1d5db;
}

.empty-stage p {
  max-width: 520px;
  margin: 0;
  color: #6b7280;
  line-height: 1.7;
}

.cover-upload {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cover-upload__preview {
  width: 240px;
  max-width: 100%;
  aspect-ratio: 16 / 9;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 18px;
  border: 1px dashed rgba(190, 198, 211, 0.9);
  background: #f8fafc;
  color: var(--muted);
}

.cover-upload__preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-upload__actions {
  display: flex;
  justify-content: flex-end;
}

.studio-list__loading,
.studio-grid__loading {
  padding: 8px;
}

@media (max-width: 1440px) {
  .studio-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 1200px) {
  .studio-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .studio-grid {
    grid-template-columns: 1fr;
  }
}
</style>
