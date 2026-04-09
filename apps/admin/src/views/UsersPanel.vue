<script setup lang="ts">
import { createUserSchema, updateUserSchema } from '@english/schemas';
import { ElMessage, ElMessageBox } from 'element-plus';
import { onMounted, ref } from 'vue';
import { userApi } from '../api/content';
import { resolveApiError } from '../api/http';
import type { User } from '../api/types';
import VForm from '../components/form/VForm.vue';
import VInput from '../components/form/VInput.vue';

interface FormExpose {
  submit: <T = Record<string, unknown>>() => Promise<T>;
  reset: (values?: Record<string, unknown>) => void;
}

const loading = ref(false);
const users = ref<User[]>([]);
const createDialogVisible = ref(false);
const editDialogVisible = ref(false);
const editingId = ref<number | null>(null);
const createFormRef = ref<FormExpose | null>(null);
const editFormRef = ref<FormExpose | null>(null);

async function load() {
  loading.value = true;
  try {
    users.value = await userApi.list();
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  createFormRef.value?.reset({ name: '', phone: '' });
  createDialogVisible.value = true;
}

async function submitCreate() {
  if (!createFormRef.value) return;
  try {
    const values = await createFormRef.value.submit<{ name: string; phone: string }>();
    await userApi.create(values);
    ElMessage.success('用户创建成功');
    createDialogVisible.value = false;
    await load();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

function openEdit(row: User) {
  editingId.value = row.id;
  editFormRef.value?.reset({ name: row.name, phone: row.phone });
  editDialogVisible.value = true;
}

async function submitEdit() {
  if (!editFormRef.value || !editingId.value) return;
  try {
    const values = await editFormRef.value.submit<{ name?: string; phone?: string }>();
    await userApi.update(editingId.value, values);
    ElMessage.success('用户更新成功');
    editDialogVisible.value = false;
    await load();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

async function removeUser(row: User) {
  try {
    await ElMessageBox.confirm(`确认删除用户「${row.name}」吗？`, '删除确认', { type: 'warning' });
    await userApi.remove(row.id);
    ElMessage.success('用户删除成功');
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
      <el-button type="primary" @click="openCreate">新增用户</el-button>
    </header>

    <el-table :data="users" v-loading="loading" border class="admin-table">
      <el-table-column type="index" label="序号" width="80" fixed="left" />
      <el-table-column prop="name" label="用户名" min-width="220" />
      <el-table-column prop="phone" label="手机号" min-width="220" />
      <el-table-column label="操作" width="220" fixed="right">
        <template #default="{ row }">
          <el-button size="small" type="primary" plain @click="openEdit(row)">编辑</el-button>
          <el-button size="small" type="danger" plain @click="removeUser(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="createDialogVisible" title="新增用户" width="520px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm ref="createFormRef" :schema="createUserSchema" :initial-values="{ name: '', phone: '' }">
        <VInput name="name" label="用户名" placeholder="请输入用户名" required />
        <VInput name="phone" label="手机号" placeholder="请输入手机号" required />
      </VForm>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editDialogVisible" title="编辑用户" width="520px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm ref="editFormRef" :schema="updateUserSchema" :initial-values="{ name: '', phone: '' }">
        <VInput name="name" label="用户名" placeholder="请输入用户名" required />
        <VInput name="phone" label="手机号" placeholder="请输入手机号" required />
      </VForm>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEdit">更新</el-button>
      </template>
    </el-dialog>
  </section>
</template>
