<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { useMessage } from 'naive-ui';
import { Icon } from '@iconify/vue';
import { dailyQuoteApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type { DailyQuote } from '@/api/types';

type FormState = {
  quoteDate: string;
  englishText: string;
  chineseText: string;
  author: string;
  source: 'ai' | 'manual';
  status: 'active' | 'disabled';
};

const message = useMessage();
const queryClient = useQueryClient();
const showForm = ref(false);
const editing = ref<DailyQuote | null>(null);
const filters = reactive({
  from: '',
  to: '',
});
const form = reactive<FormState>({
  quoteDate: '',
  englishText: '',
  chineseText: '',
  author: '',
  source: 'manual',
  status: 'active',
});

const queryKey = computed(() => ['daily-quotes', filters.from, filters.to] as const);
const quotesQuery = useQuery({
  queryKey,
  queryFn: () => dailyQuoteApi.list({ from: filters.from || undefined, to: filters.to || undefined }),
});
const rows = computed(() => quotesQuery.data.value || []);

const saveMutation = useMutation({
  mutationFn: async () => {
    const payload = {
      quoteDate: form.quoteDate,
      englishText: form.englishText.trim(),
      chineseText: form.chineseText.trim(),
      author: form.author.trim() || undefined,
      source: form.source,
      status: form.status,
    };
    if (editing.value) {
      return dailyQuoteApi.update(editing.value.id, payload);
    }
    return dailyQuoteApi.create(payload);
  },
  onSuccess: async () => {
    message.success(editing.value ? '金句已更新' : '金句已创建');
    showForm.value = false;
    await queryClient.invalidateQueries({ queryKey: ['daily-quotes'] });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const bootstrapMutation = useMutation({
  mutationFn: () => dailyQuoteApi.bootstrap(),
  onSuccess: async (result) => {
    message.success(`初始化完成：新增 ${result.created.length} 条（今日/明日已就绪）`);
    await queryClient.invalidateQueries({ queryKey: ['daily-quotes'] });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

function openCreate() {
  editing.value = null;
  Object.assign(form, {
    quoteDate: '',
    englishText: '',
    chineseText: '',
    author: '',
    source: 'manual',
    status: 'active',
  });
  showForm.value = true;
}

function openEdit(row: DailyQuote) {
  editing.value = row;
  Object.assign(form, {
    quoteDate: row.quoteDate,
    englishText: row.englishText,
    chineseText: row.chineseText,
    author: row.author || '',
    source: row.source,
    status: row.status,
  });
  showForm.value = true;
}
</script>

<template>
  <section class="daily-quotes-page">
    <header class="page-card toolbar">
      <div class="title-wrap">
        <h2>每日金句管理</h2>
        <p>支持手动维护，并按“查询当天自动补明天”的规则生成。</p>
      </div>
      <div class="actions">
        <NButton secondary :loading="bootstrapMutation.isPending.value" @click="bootstrapMutation.mutate()">
          <template #icon><Icon icon="lucide:sparkles" /></template>
          初始化今日+明日
        </NButton>
        <NButton type="primary" @click="openCreate">
          <template #icon><Icon icon="lucide:plus" /></template>
          新增金句
        </NButton>
      </div>
    </header>

    <section class="page-card filters">
      <NInput v-model:value="filters.from" placeholder="YYYY-MM-DD" />
      <NInput v-model:value="filters.to" placeholder="YYYY-MM-DD" />
      <NButton @click="quotesQuery.refetch()">
        <template #icon><Icon icon="lucide:search" /></template>
        查询
      </NButton>
    </section>

    <section class="page-card table-wrap">
      <NSpin :show="quotesQuery.isLoading.value">
        <table class="table">
          <thead>
            <tr>
              <th>日期</th>
              <th>英文</th>
              <th>中文</th>
              <th>作者</th>
              <th>来源</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in rows" :key="item.id">
              <td>{{ item.quoteDate }}</td>
              <td class="text-ellipsis">{{ item.englishText }}</td>
              <td class="text-ellipsis">{{ item.chineseText }}</td>
              <td>{{ item.author || '-' }}</td>
              <td>
                <NTag size="small" :type="item.source === 'ai' ? 'info' : 'default'">
                  {{ item.source === 'ai' ? 'AI' : '手动' }}
                </NTag>
              </td>
              <td>
                <NTag size="small" :type="item.status === 'active' ? 'success' : 'warning'">
                  {{ item.status === 'active' ? '启用' : '停用' }}
                </NTag>
              </td>
              <td>
                <NButton size="small" secondary @click="openEdit(item)">编辑</NButton>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="7" class="empty">暂无数据</td>
            </tr>
          </tbody>
        </table>
      </NSpin>
    </section>

    <NModal v-model:show="showForm" preset="card" :title="editing ? '编辑金句' : '新增金句'" class="form-modal">
      <NForm label-placement="top">
        <NFormItem label="日期"><NInput v-model:value="form.quoteDate" placeholder="YYYY-MM-DD" /></NFormItem>
        <NFormItem label="英文内容"><NInput v-model:value="form.englishText" type="textarea" :rows="3" /></NFormItem>
        <NFormItem label="中文内容"><NInput v-model:value="form.chineseText" type="textarea" :rows="3" /></NFormItem>
        <NFormItem label="作者"><NInput v-model:value="form.author" placeholder="可留空" /></NFormItem>
        <div class="two-cols">
          <NFormItem label="来源">
            <NSelect
              v-model:value="form.source"
              :options="[
                { label: '手动', value: 'manual' },
                { label: 'AI', value: 'ai' },
              ]"
            />
          </NFormItem>
          <NFormItem label="状态">
            <NSelect
              v-model:value="form.status"
              :options="[
                { label: '启用', value: 'active' },
                { label: '停用', value: 'disabled' },
              ]"
            />
          </NFormItem>
        </div>
      </NForm>
      <template #footer>
        <div class="modal-actions">
          <NButton @click="showForm = false">取消</NButton>
          <NButton
            type="primary"
            :loading="saveMutation.isPending.value"
            :disabled="!form.quoteDate || !form.englishText.trim() || !form.chineseText.trim()"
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
.daily-quotes-page { display: grid; gap: 14px; }
.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px; }
.title-wrap h2 { margin: 0; font-size: 20px; }
.title-wrap p { margin: 6px 0 0; color: var(--admin-muted); font-size: 13px; }
.actions, .filters { display: flex; align-items: center; gap: 10px; }
.filters { padding: 12px 16px; }
.filters :deep(.n-input) { width: 180px; }
.table-wrap { padding: 10px 12px; }
.table { width: 100%; border-collapse: collapse; }
.table th, .table td { border-bottom: 1px solid var(--admin-border); text-align: left; padding: 10px 8px; font-size: 13px; vertical-align: top; }
.table th { color: var(--admin-muted); font-weight: 600; font-size: 12px; }
.text-ellipsis { max-width: 380px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.empty { text-align: center; color: var(--admin-muted); padding: 30px 0 !important; }
.two-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
.form-modal { width: min(620px, 94vw); }
@media (max-width: 900px) {
  .toolbar { flex-direction: column; align-items: flex-start; }
  .actions, .filters { flex-wrap: wrap; }
  .filters :deep(.n-input) { width: 100%; }
  .two-cols { grid-template-columns: 1fr; }
}
</style>
