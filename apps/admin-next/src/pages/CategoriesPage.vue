<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, reactive, ref } from 'vue';
import { useMessage } from 'naive-ui';
import { courseCategoryApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type { CourseCategory } from '@/api/types';

const message = useMessage();
const queryClient = useQueryClient();
const showForm = ref(false);
const editing = ref<CourseCategory | null>(null);
const form = reactive({ name: '', code: '', order: 0, parentId: null as number | null });
const categories = useQuery({ queryKey: ['categories'], queryFn: () => courseCategoryApi.list() });
const categoryRows = computed(() => categories.data.value || []);

const saveMutation = useMutation({
  mutationFn: () => (editing.value ? courseCategoryApi.update(editing.value.id, form) : courseCategoryApi.create(form)),
  onSuccess: async () => {
    message.success(editing.value ? '分类已更新' : '分类已创建');
    showForm.value = false;
    await queryClient.invalidateQueries({ queryKey: ['categories'] });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

function openCreate() {
  editing.value = null;
  Object.assign(form, { name: '', code: '', order: (categories.data.value?.length || 0) + 1, parentId: null });
  showForm.value = true;
}

function openEdit(item: CourseCategory) {
  editing.value = item;
  Object.assign(form, { name: item.name, code: item.code, order: item.order, parentId: item.parentId || null });
  showForm.value = true;
}
</script>

<template>
  <section class="simple-page">
    <header class="page-head page-card">
      <div>
        <p class="kicker">Taxonomy</p>
        <h2 class="page-title">分类管理</h2>
        <p class="page-subtitle">使用稳定编码管理课程分类，方便后续迁移和发布。</p>
      </div>
      <NButton type="primary" @click="openCreate"><template #icon><Icon icon="lucide:plus" /></template>新增分类</NButton>
    </header>

    <div class="list-panel page-card">
      <NSpin :show="categories.isLoading.value">
        <div v-for="item in categoryRows" :key="item.id" class="list-row">
          <div>
            <strong>{{ item.name }}</strong>
            <span>{{ item.code }} · 排序 {{ item.order }}</span>
          </div>
          <NButton size="small" secondary @click="openEdit(item)">编辑</NButton>
        </div>
      </NSpin>
    </div>

    <NModal v-model:show="showForm" preset="card" :title="editing ? '编辑分类' : '新增分类'" class="form-modal">
      <NForm label-placement="top">
        <NFormItem label="分类名称"><NInput v-model:value="form.name" /></NFormItem>
        <NFormItem label="分类编码"><NInput v-model:value="form.code" placeholder="daily-speaking" /></NFormItem>
        <NFormItem label="排序"><NInputNumber v-model:value="form.order" :min="0" /></NFormItem>
      </NForm>
      <template #footer><div class="modal-actions"><NButton @click="showForm = false">取消</NButton><NButton type="primary" :loading="saveMutation.isPending.value" @click="saveMutation.mutate()">保存</NButton></div></template>
    </NModal>
  </section>
</template>

<style scoped>
.simple-page { display: grid; gap: 18px; }
.page-head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 18px; padding: 24px; }
.list-panel { padding: 10px; }
.list-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; border-radius: 10px; padding: 14px; }
.list-row:hover { background: var(--admin-surface-soft); }
.list-row strong, .list-row span { display: block; }
.list-row span { margin-top: 4px; color: var(--admin-muted); font-size: 13px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
.form-modal { max-width: 520px; }
</style>
