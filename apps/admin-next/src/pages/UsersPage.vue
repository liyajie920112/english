<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, reactive, ref } from 'vue';
import { useMessage } from 'naive-ui';
import { userApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type { User } from '@/api/types';

const message = useMessage();
const queryClient = useQueryClient();
const showForm = ref(false);
const editing = ref<User | null>(null);
const form = reactive({ name: '', phone: '' });
const users = useQuery({ queryKey: ['users'], queryFn: () => userApi.list() });
const userRows = computed(() => users.data.value || []);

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

    <div class="user-grid">
      <article v-for="item in userRows" :key="item.id" class="user-card page-card">
        <span>{{ item.name?.slice(0, 1) || '用' }}</span>
        <strong>{{ item.name || '未命名用户' }}</strong>
        <p>{{ item.phone || item.email || '暂无账号信息' }}</p>
        <NButton size="small" secondary @click="openEdit(item)">编辑</NButton>
      </article>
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
.simple-page { display: grid; gap: 18px; }
.page-head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 18px; padding: 24px; }
.user-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
.user-card { display: grid; justify-items: start; gap: 8px; padding: 18px; }
.user-card > span { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 50%; background: #f2f9ff; color: var(--admin-blue); font-weight: 700; }
.user-card strong { font-size: 16px; }
.user-card p { margin: 0; color: var(--admin-muted); }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
.form-modal { max-width: 520px; }
</style>
