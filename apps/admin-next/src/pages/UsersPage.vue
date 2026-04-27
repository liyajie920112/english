<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, reactive, shallowRef } from 'vue';
import { useMessage } from 'naive-ui';
import { userApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type { User } from '@/api/types';

const message = useMessage();
const queryClient = useQueryClient();
const showForm = shallowRef(false);
const editing = shallowRef<User | null>(null);
const form = reactive({ name: '', phone: '' });
const filters = reactive({ phone: '' });
const users = useQuery({ queryKey: ['users'], queryFn: () => userApi.list() });
const totalUsers = computed(() => users.data.value?.length || 0);
const userRows = computed(() => {
  const keyword = filters.phone.trim();
  if (!keyword) return users.data.value || [];
  return (users.data.value || []).filter((item) => (item.phone || '').includes(keyword));
});

const saveMutation = useMutation({
  mutationFn: () => (editing.value ? userApi.update(editing.value.id, form) : userApi.create(form)),
  onSuccess: async () => {
    message.success(editing.value ? '用户已更新' : '用户已创建');
    showForm.value = false;
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

function openCreate() {
  editing.value = null;
  Object.assign(form, { name: '', phone: '' });
  showForm.value = true;
}

function openEdit(item: User) {
  editing.value = item;
  Object.assign(form, { name: item.name, phone: item.phone || '' });
  showForm.value = true;
}
</script>

<template>
  <section class="simple-page">
    <header class="page-head page-card">
      <div>
        <p class="kicker">Users</p>
        <h2 class="page-title">用户管理</h2>
        <p class="page-subtitle">保留轻量用户维护能力，新后台不在此承载复杂运营流程。</p>
      </div>
      <NButton type="primary" @click="openCreate"><template #icon><Icon icon="lucide:user-plus" /></template>新增用户</NButton>
    </header>

    <section class="filters-panel page-card">
      <div class="filters-copy">
        <strong>筛选条件</strong>
        <span>支持按手机号快速定位用户，当前共 {{ userRows.length }} / {{ totalUsers }} 条。</span>
      </div>
      <NInput v-model:value="filters.phone" clearable placeholder="输入手机号查询">
        <template #prefix><Icon icon="lucide:search" /></template>
      </NInput>
    </section>

    <div class="table-panel page-card">
      <NSpin :show="users.isLoading.value">
        <NEmpty v-if="!userRows.length" :description="filters.phone ? '未找到匹配用户' : '暂无用户'" class="table-empty" />
        <NTable v-else striped :bordered="false" :single-line="false" class="users-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>姓名</th>
              <th>账号</th>
              <th>手机号</th>
              <th>邮箱</th>
              <th class="table-actions-head">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in userRows" :key="item.id">
              <td class="table-id">#{{ item.id }}</td>
              <td>
                <div class="user-name-cell">
                  <span class="user-avatar">{{ item.name?.slice(0, 1) || '用' }}</span>
                  <strong>{{ item.name || '未命名用户' }}</strong>
                </div>
              </td>
              <td>{{ item.phone || item.email || '暂无账号信息' }}</td>
              <td>{{ item.phone || '未填写' }}</td>
              <td>{{ item.email || '未填写' }}</td>
              <td class="table-actions-cell">
                <NButton size="small" secondary @click="openEdit(item)">编辑</NButton>
              </td>
            </tr>
          </tbody>
        </NTable>
      </NSpin>
    </div>

    <NModal v-model:show="showForm" preset="card" :title="editing ? '编辑用户' : '新增用户'" class="form-modal">
      <NForm label-placement="top">
        <NFormItem label="姓名"><NInput v-model:value="form.name" /></NFormItem>
        <NFormItem label="手机号"><NInput v-model:value="form.phone" /></NFormItem>
      </NForm>
      <template #footer><div class="modal-actions"><NButton @click="showForm = false">取消</NButton><NButton type="primary" :loading="saveMutation.isPending.value" @click="saveMutation.mutate()">保存</NButton></div></template>
    </NModal>
  </section>
</template>

<style scoped>
.simple-page { display: grid; width: 100%; gap: 18px; }
.page-head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 18px; padding: 24px; }
.filters-panel {
  display: grid;
  grid-template-columns: minmax(0, 220px) minmax(0, 360px);
  align-items: center;
  gap: 18px;
  padding: 18px 24px;
}
.filters-copy strong {
  display: block;
  color: var(--admin-text);
  font-size: 15px;
}
.filters-copy span {
  display: block;
  margin-top: 4px;
  color: var(--admin-muted);
  font-size: 13px;
}
.table-panel { width: 100%; padding: 12px 14px; overflow: hidden; }
.table-empty { padding: 40px 0; }
.users-table,
.users-table :deep(table) { width: 100%; }
.users-table :deep(th) {
  font-size: 12px;
  font-weight: 700;
  color: var(--admin-muted);
  background: transparent;
}
.users-table :deep(td) {
  font-size: 14px;
  color: var(--admin-text);
  vertical-align: middle;
}
.table-id {
  font-variant-numeric: tabular-nums;
  color: var(--admin-muted);
  white-space: nowrap;
}
.user-name-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 180px;
}
.user-avatar {
  display: inline-grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 50%;
  background: #f2f9ff;
  color: var(--admin-blue);
  font-weight: 700;
  flex: 0 0 auto;
}
.table-actions-head,
.table-actions-cell {
  text-align: right;
  white-space: nowrap;
}
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
.form-modal { max-width: 520px; }

@media (max-width: 900px) {
  .filters-panel {
    grid-template-columns: 1fr;
    padding: 16px;
  }
}
</style>
