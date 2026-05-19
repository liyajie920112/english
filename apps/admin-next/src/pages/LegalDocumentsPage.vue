<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { NButton, useMessage } from 'naive-ui';
import { legalApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type { LegalDocument } from '@/api/types';
import { h } from 'vue';

const message = useMessage();
const queryClient = useQueryClient();
const showForm = ref(false);
const editing = ref<LegalDocument | null>(null);

const filters = reactive<{ docType?: 'terms' | 'privacy'; status?: 'draft' | 'published' }>({});
const form = reactive({
  docType: 'terms' as 'terms' | 'privacy',
  version: '',
  title: '',
  content: '',
  status: 'draft' as 'draft' | 'published',
});

const query = useQuery({
  queryKey: computed(() => ['legal-documents', filters.docType || '', filters.status || '']),
  queryFn: () => legalApi.list({ docType: filters.docType, status: filters.status }),
});
const rows = computed(() => query.data.value || []);

const saveMutation = useMutation({
  mutationFn: async () => {
    const payload = {
      version: form.version.trim(),
      title: form.title.trim(),
      content: form.content.trim(),
      status: form.status,
    };
    if (editing.value) {
      return legalApi.update(editing.value.id, payload);
    }
    return legalApi.create({
      ...payload,
      docType: form.docType,
    });
  },
  onSuccess: async () => {
    message.success(editing.value ? '协议已更新' : '协议已创建');
    showForm.value = false;
    await queryClient.invalidateQueries({ queryKey: ['legal-documents'] });
  },
  onError: (e) => message.error(resolveApiError(e)),
});

const publishMutation = useMutation({
  mutationFn: (id: number) => legalApi.publish(id),
  onSuccess: async () => {
    message.success('发布成功，用户将被要求重新同意新版本');
    await queryClient.invalidateQueries({ queryKey: ['legal-documents'] });
  },
  onError: (e) => message.error(resolveApiError(e)),
});

function openCreate() {
  editing.value = null;
  Object.assign(form, { docType: 'terms', version: '', title: '', content: '', status: 'draft' });
  showForm.value = true;
}

function openEdit(row: LegalDocument) {
  editing.value = row;
  Object.assign(form, {
    docType: row.docType,
    version: row.version,
    title: row.title,
    content: row.content,
    status: row.status,
  });
  showForm.value = true;
}
</script>

<template>
  <section class="legal-page">
    <header class="page-card toolbar">
      <div class="title-wrap">
        <h2>协议管理</h2>
        <p>版本化管理用户协议与隐私政策，发布后自动触发重同意。</p>
      </div>
      <NButton type="primary" @click="openCreate">新增协议版本</NButton>
    </header>

    <section class="page-card filters">
      <NSelect
        v-model:value="filters.docType"
        clearable
        placeholder="协议类型"
        :options="[
          { label: '用户协议', value: 'terms' },
          { label: '隐私政策', value: 'privacy' },
        ]"
      />
      <NSelect
        v-model:value="filters.status"
        clearable
        placeholder="状态"
        :options="[
          { label: '草稿', value: 'draft' },
          { label: '已发布', value: 'published' },
        ]"
      />
      <NButton @click="query.refetch()">查询</NButton>
    </section>

    <section class="page-card table-wrap">
      <NDataTable
        :loading="query.isLoading.value"
        :data="rows"
        :columns="[
          { title: '类型', key: 'docType', render: (row: any) => row.docType === 'terms' ? '用户协议' : '隐私政策' },
          { title: '版本', key: 'version' },
          { title: '标题', key: 'title' },
          { title: '状态', key: 'status', render: (row: any) => row.status === 'published' ? '已发布' : '草稿' },
          { title: '发布时间', key: 'publishedAt', render: (row: any) => row.publishedAt ? new Date(row.publishedAt).toLocaleString() : '-' },
          {
            title: '操作',
            key: 'actions',
            render: (row: any) => [
              h(NButton, { size: 'small', secondary: true, onClick: () => openEdit(row) }, { default: () => '编辑' }),
              h(NButton, {
                size: 'small',
                type: row.status === 'published' ? 'default' : 'success',
                disabled: row.status === 'published',
                loading: publishMutation.isPending.value,
                style: 'margin-left:8px',
                onClick: () => publishMutation.mutate(row.id),
              }, { default: () => row.status === 'published' ? '已发布' : '发布' }),
            ],
          },
        ]"
      />
    </section>

    <NModal v-model:show="showForm" preset="card" :title="editing ? '编辑协议' : '新增协议'" class="form-modal">
      <NForm label-placement="top">
        <div class="two-cols">
          <NFormItem label="类型">
            <NSelect
              v-model:value="form.docType"
              :disabled="!!editing"
              :options="[
                { label: '用户协议', value: 'terms' },
                { label: '隐私政策', value: 'privacy' },
              ]"
            />
          </NFormItem>
          <NFormItem label="版本"><NInput v-model:value="form.version" placeholder="例如 v1.0.0" /></NFormItem>
        </div>
        <NFormItem label="标题"><NInput v-model:value="form.title" /></NFormItem>
        <NFormItem label="内容（Markdown）">
          <NInput
            v-model:value="form.content"
            type="textarea"
            :rows="12"
            placeholder="支持 Markdown，发布后会自动转换为 HTML 供用户端展示"
          />
        </NFormItem>
        <NFormItem label="状态">
          <NSelect
            v-model:value="form.status"
            :options="[
              { label: '草稿', value: 'draft' },
              { label: '发布', value: 'published' },
            ]"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <div class="modal-actions">
          <NButton @click="showForm = false">取消</NButton>
          <NButton
            type="primary"
            :loading="saveMutation.isPending.value"
            :disabled="!form.version.trim() || !form.title.trim() || !form.content.trim()"
            @click="saveMutation.mutate()"
          >
            保存
          </NButton>
        </div>
      </template>
    </NModal>
  </section>
</template>

<style scoped>
.legal-page { display: grid; gap: 14px; }
.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px; }
.title-wrap h2 { margin: 0; font-size: 20px; }
.title-wrap p { margin: 6px 0 0; color: var(--admin-muted); font-size: 13px; }
.filters { display: flex; align-items: center; gap: 10px; padding: 12px 16px; }
.filters :deep(.n-select) { width: 220px; }
.table-wrap { padding: 10px 12px; }
.form-modal { width: min(820px, 96vw); }
.two-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
@media (max-width: 900px) {
  .toolbar { flex-direction: column; align-items: flex-start; }
  .filters { flex-wrap: wrap; }
  .filters :deep(.n-select) { width: 100%; }
  .two-cols { grid-template-columns: 1fr; }
}
</style>
