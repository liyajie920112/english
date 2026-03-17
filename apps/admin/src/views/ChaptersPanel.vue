<script setup lang="ts">
import { createChapterSchema, updateChapterSchema } from '@english/schemas';
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, nextTick, onMounted, ref } from 'vue';
import { chapterApi, courseApi } from '../api/content';
import { resolveApiError } from '../api/http';
import type { Chapter, Course } from '../api/types';
import VForm from '../components/form/VForm.vue';
import VInput from '../components/form/VInput.vue';
import VNumber from '../components/form/VNumber.vue';
import VSelect from '../components/form/VSelect.vue';

interface FormExpose {
  submit: <T = Record<string, unknown>>() => Promise<T>;
  reset: (values?: Record<string, unknown>) => void;
}

const loading = ref(false);
const courses = ref<Course[]>([]);
const chapters = ref<Chapter[]>([]);
const selectedCourseId = ref<number | undefined>();
const createDialogVisible = ref(false);
const editDialogVisible = ref(false);
const editingId = ref<number | null>(null);
const createFormRef = ref<FormExpose | null>(null);
const editFormRef = ref<FormExpose | null>(null);
const editInitialValues = ref<{
  title: string;
  description: string;
  order: number;
  courseId: number | undefined;
}>({
  title: '',
  description: '',
  order: 1,
  courseId: undefined,
});

const courseOptions = computed(() => courses.value.map((c) => ({ label: c.title, value: c.id })));

async function loadCourses() {
  courses.value = await courseApi.list();
  if (!selectedCourseId.value && courses.value.length) {
    selectedCourseId.value = courses.value[0].id;
  }
}

async function loadChapters() {
  loading.value = true;
  try {
    chapters.value = await chapterApi.list(selectedCourseId.value);
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  createFormRef.value?.reset({
    title: '',
    description: '',
    order: 1,
    courseId: selectedCourseId.value,
  });
  createDialogVisible.value = true;
}

async function submitCreate() {
  if (!createFormRef.value) return;
  try {
    const values = await createFormRef.value.submit<{
      title: string;
      description?: string;
      order?: number;
      courseId: number;
    }>();
    await chapterApi.create(values);
    ElMessage.success('章节创建成功');
    createDialogVisible.value = false;
    await loadChapters();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

async function openEdit(row: Chapter) {
  editingId.value = row.id;
  editInitialValues.value = {
    title: row.title,
    description: row.description || '',
    order: row.order,
    courseId: row.courseId,
  };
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
      order?: number;
      courseId?: number;
    }>();
    await chapterApi.update(editingId.value, values);
    ElMessage.success('章节更新成功');
    editDialogVisible.value = false;
    await loadChapters();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

async function removeChapter(row: Chapter) {
  try {
    await ElMessageBox.confirm(`确认删除章节「${row.title}」吗？`, '删除确认', { type: 'warning' });
    await chapterApi.remove(row.id);
    ElMessage.success('章节删除成功');
    await loadChapters();
  } catch (error) {
    if (error === 'cancel' || (error instanceof Error && error.message === 'cancel')) return;
    ElMessage.error(resolveApiError(error));
  }
}

onMounted(async () => {
  await loadCourses();
  await loadChapters();
});
</script>

<template>
  <section class="table-page">
    <header class="table-header">
      <div class="table-actions">
        <el-select v-model="selectedCourseId" placeholder="按课程筛选" style="width: 220px" @change="loadChapters">
          <el-option v-for="course in courses" :key="course.id" :value="course.id" :label="course.title" />
        </el-select>
        <el-button type="primary" @click="openCreate">新增章节</el-button>
      </div>
    </header>

    <el-table :data="chapters" v-loading="loading" border class="admin-table">
      <el-table-column type="index" label="序号" width="80" fixed="left" />
      <el-table-column prop="title" label="章节标题" min-width="220" />
      <el-table-column prop="description" label="章节描述" min-width="260" />
      <el-table-column prop="order" label="排序" width="120" />
      <el-table-column label="所属课程" min-width="200">
        <template #default="{ row }">
          {{ courses.find((item) => item.id === row.courseId)?.title || '-' }}
        </template>
      </el-table-column>
      <el-table-column label="操作" width="220" fixed="right">
        <template #default="{ row }">
          <el-button size="small" type="primary" plain @click="openEdit(row)">编辑</el-button>
          <el-button size="small" type="danger" plain @click="removeChapter(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="createDialogVisible" title="新增章节" width="600px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm
        ref="createFormRef"
        :schema="createChapterSchema"
        :initial-values="{ title: '', description: '', order: 1, courseId: selectedCourseId }"
      >
        <VInput name="title" label="章节标题" placeholder="请输入章节标题" required />
        <VInput name="description" label="章节描述" type="textarea" placeholder="请输入章节描述" :rows="3" />
        <div class="inline-fields">
          <VNumber name="order" label="排序" :min="0" />
          <VSelect name="courseId" label="所属课程" placeholder="请选择课程" :options="courseOptions" required />
        </div>
      </VForm>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editDialogVisible" title="编辑章节" width="600px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm
        ref="editFormRef"
        :schema="updateChapterSchema"
        :initial-values="editInitialValues"
      >
        <VInput name="title" label="章节标题" placeholder="请输入章节标题" required />
        <VInput name="description" label="章节描述" type="textarea" placeholder="请输入章节描述" :rows="3" />
        <div class="inline-fields">
          <VNumber name="order" label="排序" :min="0" />
          <VSelect name="courseId" label="所属课程" placeholder="请选择课程" :options="courseOptions" required />
        </div>
      </VForm>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEdit">更新</el-button>
      </template>
    </el-dialog>
  </section>
</template>
