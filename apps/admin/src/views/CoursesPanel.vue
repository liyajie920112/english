<script setup lang="ts">
import { createCourseSchema, updateCourseSchema } from '@english/schemas';
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, nextTick, onMounted, ref } from 'vue';
import { courseApi, courseCategoryApi } from '../api/content';
import type { Course, CourseCategory } from '../api/types';
import VForm from '../components/form/VForm.vue';
import VInput from '../components/form/VInput.vue';
import VSelect from '../components/form/VSelect.vue';

interface FormExpose {
  submit: <T = Record<string, unknown>>() => Promise<T>;
  reset: (values?: Record<string, unknown>) => void;
}

const loading = ref(false);
const courses = ref<Course[]>([]);
const categories = ref<CourseCategory[]>([]);
const createDialogVisible = ref(false);
const editDialogVisible = ref(false);
const editingId = ref<number | null>(null);
const createFormRef = ref<FormExpose | null>(null);
const editFormRef = ref<FormExpose | null>(null);
const editInitialValues = ref<{ title: string; description: string; categoryId: number | null }>({
  title: '',
  description: '',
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
  createFormRef.value?.reset({ title: '', description: '', categoryId: null });
  createDialogVisible.value = true;
}

async function submitCreate() {
  if (!createFormRef.value) return;
  try {
    const values = await createFormRef.value.submit<{
      title: string;
      description?: string;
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
    categoryId: row.categoryId ?? null,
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
  await ElMessageBox.confirm(`确认删除课程「${row.title}」吗？`, '删除确认', {
    type: 'warning',
  });
  await courseApi.remove(row.id);
  ElMessage.success('课程删除成功');
  await load();
}

onMounted(load);
</script>

<template>
  <section class="table-page">
    <header class="table-header">
      <div>
        <h2>课程管理</h2>
        <p>维护练习课程和课程简介</p>
      </div>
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
        :initial-values="{ title: '', description: '', categoryId: null }"
      >
        <VInput name="title" label="课程标题" placeholder="请输入课程标题" required />
        <VInput name="description" label="课程描述" type="textarea" placeholder="请输入课程描述" :rows="3" />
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
        <VSelect name="categoryId" label="课程分类" placeholder="可选分类" :options="categoryOptions" clearable />
      </VForm>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEdit">更新</el-button>
      </template>
    </el-dialog>
  </section>
</template>
