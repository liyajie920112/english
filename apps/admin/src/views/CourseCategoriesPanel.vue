<script setup lang="ts">
import { createCourseCategorySchema, updateCourseCategorySchema } from '@english/schemas';
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, nextTick, onMounted, ref } from 'vue';
import { courseCategoryApi } from '../api/content';
import { resolveApiError } from '../api/http';
import type { CourseCategory } from '../api/types';
import VForm from '../components/form/VForm.vue';
import VInput from '../components/form/VInput.vue';
import VNumber from '../components/form/VNumber.vue';
import VSelect from '../components/form/VSelect.vue';

interface FormExpose {
  submit: <T = Record<string, unknown>>() => Promise<T>;
  reset: (values?: Record<string, unknown>) => void;
}

const loading = ref(false);
const categories = ref<CourseCategory[]>([]);
const createDialogVisible = ref(false);
const editDialogVisible = ref(false);
const editingId = ref<number | null>(null);
const createFormRef = ref<FormExpose | null>(null);
const editFormRef = ref<FormExpose | null>(null);
const editInitialValues = ref<{ code: string; name: string; order: number; parentId: number | null }>({
  code: '',
  name: '',
  order: 0,
  parentId: null,
});

const flatOptions = computed(() => {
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

const parentOptions = computed(() => flatOptions.value.map((item) => ({ label: item.label, value: item.id })));

async function load() {
  loading.value = true;
  try {
    categories.value = await courseCategoryApi.tree();
  } finally {
    loading.value = false;
  }
}

function openCreate(parentId: number | null = null) {
  createFormRef.value?.reset({ code: '', name: '', order: 0, parentId });
  createDialogVisible.value = true;
}

async function submitCreate() {
  if (!createFormRef.value) return;
  try {
    const values = await createFormRef.value.submit<{
      code: string;
      name: string;
      order?: number;
      parentId?: number | null;
    }>();
    await courseCategoryApi.create(values);
    ElMessage.success('分类创建成功');
    createDialogVisible.value = false;
    await load();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

async function openEdit(node: CourseCategory) {
  editingId.value = node.id;
  editInitialValues.value = {
    code: node.code,
    name: node.name,
    order: node.order,
    parentId: node.parentId ?? null,
  };
  editDialogVisible.value = true;
  await nextTick();
  editFormRef.value?.reset(editInitialValues.value);
}

async function submitEdit() {
  if (!editFormRef.value || !editingId.value) return;
  try {
    const values = await editFormRef.value.submit<{
      code?: string;
      name?: string;
      order?: number;
      parentId?: number | null;
    }>();
    await courseCategoryApi.update(editingId.value, values);
    ElMessage.success('分类更新成功');
    editDialogVisible.value = false;
    await load();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

async function removeNode(node: CourseCategory) {
  try {
    await ElMessageBox.confirm(`确认删除分类「${node.name}」吗？`, '删除确认', { type: 'warning' });
    await courseCategoryApi.remove(node.id);
    ElMessage.success('分类删除成功');
    await load();
  } catch (error) {
    if (error === 'cancel' || (error instanceof Error && error.message === 'cancel')) return;
    ElMessage.error(resolveApiError(error));
  }
}

onMounted(load);
</script>

<template>
  <section class="table-page">
    <header class="table-header">
      <el-button type="primary" @click="openCreate(null)">新增一级分类</el-button>
    </header>

    <div class="category-tree-card" v-loading="loading">
      <el-tree :data="categories" node-key="id" default-expand-all>
        <template #default="{ data }">
          <div class="tree-node">
            <span>{{ data.name }}</span>
            <small>编码: {{ data.code }}</small>
            <small>排序: {{ data.order }}</small>
            <small>课程: {{ data._count?.courses || 0 }}</small>
            <div class="node-actions">
              <el-button size="small" @click="openCreate(data.id)">加子类</el-button>
              <el-button size="small" type="primary" plain @click="openEdit(data)">编辑</el-button>
              <el-button size="small" type="danger" plain @click="removeNode(data)">删除</el-button>
            </div>
          </div>
        </template>
      </el-tree>
    </div>

    <el-dialog v-model="createDialogVisible" title="新增分类" width="540px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm
        ref="createFormRef"
        :schema="createCourseCategorySchema"
        :initial-values="{ code: '', name: '', order: 0, parentId: null }"
      >
        <VInput name="code" label="分类编码" placeholder="如 junior_grade_7 / spoken_basic" required />
        <VInput name="name" label="分类名称" placeholder="请输入分类名称" required />
        <div class="inline-fields">
          <VNumber name="order" label="排序" :min="0" />
          <VSelect name="parentId" label="父级分类" placeholder="不选则为一级分类" :options="parentOptions" clearable />
        </div>
      </VForm>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editDialogVisible" title="编辑分类" width="540px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm
        ref="editFormRef"
        :schema="updateCourseCategorySchema"
        :initial-values="editInitialValues"
      >
        <VInput name="code" label="分类编码" placeholder="如 junior_grade_7 / spoken_basic" required />
        <VInput name="name" label="分类名称" placeholder="请输入分类名称" required />
        <div class="inline-fields">
          <VNumber name="order" label="排序" :min="0" />
          <VSelect name="parentId" label="父级分类" placeholder="不选则为一级分类" :options="parentOptions" clearable />
        </div>
      </VForm>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEdit">更新</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.category-tree-card {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 14px;
  background: #fff;
}

.tree-node {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}

.tree-node span {
  font-weight: 600;
}

.tree-node small {
  color: #64748b;
}

.node-actions {
  margin-left: auto;
  display: inline-flex;
  gap: 6px;
}
</style>
