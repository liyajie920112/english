<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useMutation, useQuery } from '@tanstack/vue-query';
import { Icon } from '@iconify/vue';
import { useMessage } from 'naive-ui';
import type { UploadFileInfo } from 'naive-ui';
import { courseApi, importApi } from '@/api/content';
import type { CourseImportTaskStatus } from '@/api/types';
import { resolveApiError } from '@/api/http';

const message = useMessage();

const file = ref<File | null>(null);
const dryRun = ref(true);
const conflictStrategy = ref<'overwrite' | 'skip'>('overwrite');
const exportSelectedCoursePublicIds = ref<string[]>([]);
const includeSecurePayloads = ref(true);
const currentTask = ref<CourseImportTaskStatus | null>(null);
const polling = ref(false);
let pollingTimer: ReturnType<typeof setTimeout> | null = null;

const canSubmit = computed(() => Boolean(file.value) && !submitMutation.isPending.value);
const coursesQuery = useQuery({
  queryKey: ['admin-courses-for-export'],
  queryFn: () => courseApi.list(),
});
const exportCourseOptions = computed(() =>
  (coursesQuery.data.value || [])
    .filter((item) => item.publicId)
    .map((item) => ({ label: item.title, value: String(item.publicId) })),
);

function clearPollingTimer() {
  if (pollingTimer) {
    clearTimeout(pollingTimer);
    pollingTimer = null;
  }
}

async function pollTask(taskId: string) {
  polling.value = true;
  clearPollingTimer();

  try {
    const status = await importApi.getTaskStatus(taskId);
    currentTask.value = status;

    if (status.status === 'pending' || status.status === 'running') {
      pollingTimer = setTimeout(() => {
        void pollTask(taskId);
      }, 1500);
      return;
    }

    polling.value = false;
  } catch (error) {
    polling.value = false;
    message.error(resolveApiError(error));
  }
}

const submitMutation = useMutation({
  mutationFn: async () => {
    if (!file.value) throw new Error('请先选择导入包');
    return importApi.uploadBundle(file.value, {
      dryRun: dryRun.value,
      conflictStrategy: conflictStrategy.value,
    });
  },
  onSuccess: async (result) => {
    message.success(dryRun.value ? '预检任务已提交' : '导入任务已提交');
    await pollTask(result.taskId);
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const exportMutation = useMutation({
  mutationFn: async () => {
    const blob = await importApi.exportBundle({
      coursePublicIds: exportSelectedCoursePublicIds.value,
      includeSecurePayloads: includeSecurePayloads.value,
    });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `course-export-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.zip`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(url);
  },
  onSuccess: () => message.success('导出成功'),
  onError: (error) => message.error(resolveApiError(error)),
});

function onSelectFile(fileList: UploadFileInfo[]) {
  const picked = fileList[0]?.file;
  file.value = picked instanceof File ? picked : null;
}

function handleSubmit() {
  submitMutation.mutate();
}

function handleExport() {
  exportMutation.mutate();
}

onBeforeUnmount(() => {
  clearPollingTimer();
});
</script>

<template>
  <section class="course-import-page">
    <header class="page-card toolbar">
      <div class="title-wrap">
        <h2>课程数据导入</h2>
        <p>上传本地导出的 zip 包，服务端只做校验与写库，不触发 AI / TTS / 密文发布。</p>
      </div>
    </header>

    <section class="page-card form-wrap">
      <NForm label-placement="top">
        <NFormItem label="导入包（zip）">
          <NUpload
            :max="1"
            :default-upload="false"
            accept=".zip"
            @update:file-list="onSelectFile"
          >
            <NButton>
              <template #icon><Icon icon="lucide:upload" /></template>
              选择文件
            </NButton>
          </NUpload>
          <p v-if="file" class="file-tip">已选择：{{ file.name }}</p>
        </NFormItem>

        <div class="grid-two">
          <NFormItem label="执行模式">
            <NRadioGroup v-model:value="dryRun">
              <NSpace>
                <NRadio :value="true">仅预检（不落库）</NRadio>
                <NRadio :value="false">执行导入</NRadio>
              </NSpace>
            </NRadioGroup>
          </NFormItem>

          <NFormItem label="冲突策略">
            <NSelect
              v-model:value="conflictStrategy"
              :options="[
                { label: '覆盖更新（推荐）', value: 'overwrite' },
                { label: '遇到已存在则跳过', value: 'skip' },
              ]"
            />
          </NFormItem>
        </div>

        <div class="actions">
          <NButton type="primary" :disabled="!canSubmit" :loading="submitMutation.isPending.value" @click="handleSubmit">
            <template #icon><Icon icon="lucide:play" /></template>
            {{ dryRun ? '开始预检' : '开始导入' }}
          </NButton>
        </div>
      </NForm>
    </section>

    <section class="page-card form-wrap">
      <h3 class="section-title">导出课程包</h3>
      <p class="section-subtitle">可按课程导出 zip；不选课程时默认导出全部。</p>
      <NForm label-placement="top">
        <NFormItem label="课程范围">
          <NSelect
            v-model:value="exportSelectedCoursePublicIds"
            multiple
            filterable
            clearable
            :options="exportCourseOptions"
            placeholder="留空表示导出全部课程"
          />
        </NFormItem>
        <NFormItem label="章节密文元数据">
          <NRadioGroup v-model:value="includeSecurePayloads">
            <NSpace>
              <NRadio :value="true">包含</NRadio>
              <NRadio :value="false">不包含</NRadio>
            </NSpace>
          </NRadioGroup>
        </NFormItem>
        <div class="actions">
          <NButton type="primary" secondary :loading="exportMutation.isPending.value" @click="handleExport">
            <template #icon><Icon icon="lucide:download" /></template>
            导出 zip
          </NButton>
        </div>
      </NForm>
    </section>

    <section v-if="currentTask" class="page-card result-wrap">
      <div class="result-head">
        <h3>任务结果</h3>
        <NTag :type="currentTask.status === 'failed' ? 'error' : currentTask.status === 'partial' ? 'warning' : 'success'">
          {{ currentTask.status }}
        </NTag>
      </div>

      <div class="stats-grid">
        <div class="stat-item"><span>课程</span><strong>{{ currentTask.totalCourses }}</strong></div>
        <div class="stat-item"><span>章节</span><strong>{{ currentTask.totalChapters }}</strong></div>
        <div class="stat-item"><span>句子</span><strong>{{ currentTask.totalSentences }}</strong></div>
        <div class="stat-item"><span>密文元数据</span><strong>{{ currentTask.totalSecurePayloads }}</strong></div>
        <div class="stat-item"><span>成功</span><strong>{{ currentTask.successCount }}</strong></div>
        <div class="stat-item"><span>跳过</span><strong>{{ currentTask.skippedCount }}</strong></div>
        <div class="stat-item"><span>失败</span><strong>{{ currentTask.failedCount }}</strong></div>
      </div>

      <NSpin :show="polling || currentTask.status === 'pending' || currentTask.status === 'running'">
        <div class="failures" v-if="Array.isArray(currentTask.failedItems) && currentTask.failedItems.length">
          <h4>失败明细</h4>
          <ul>
            <li v-for="(item, idx) in currentTask.failedItems" :key="`${item.scope}-${item.publicId || idx}`">
              <code>{{ item.scope }}</code>
              <span>{{ item.publicId || '-' }}</span>
              <span>{{ item.message }}</span>
            </li>
          </ul>
        </div>
      </NSpin>
    </section>
  </section>
</template>

<style scoped>
.course-import-page { display: grid; gap: 14px; }
.toolbar { padding: 16px; }
.title-wrap h2 { margin: 0; font-size: 20px; }
.title-wrap p { margin: 6px 0 0; color: var(--admin-muted); font-size: 13px; }
.section-title { margin: 0; font-size: 16px; }
.section-subtitle { margin: 6px 0 14px; color: var(--admin-muted); font-size: 13px; }
.form-wrap { padding: 16px; }
.grid-two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.actions { display: flex; justify-content: flex-end; }
.file-tip { margin: 8px 0 0; color: var(--admin-muted); font-size: 12px; }
.result-wrap { padding: 16px; display: grid; gap: 14px; }
.result-head { display: flex; align-items: center; justify-content: space-between; }
.result-head h3 { margin: 0; font-size: 17px; }
.stats-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
}
.stat-item {
  border: 1px solid var(--admin-border);
  border-radius: 10px;
  padding: 10px;
  background: #fff;
}
.stat-item span { display: block; color: var(--admin-muted); font-size: 12px; }
.stat-item strong { font-size: 18px; }
.failures h4 { margin: 0 0 8px; font-size: 14px; }
.failures ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.failures li {
  display: grid;
  grid-template-columns: 100px 220px 1fr;
  gap: 8px;
  border: 1px solid var(--admin-border);
  border-radius: 8px;
  padding: 8px;
  font-size: 12px;
}
@media (max-width: 1200px) {
  .stats-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .failures li { grid-template-columns: 90px 1fr; }
}
@media (max-width: 900px) {
  .grid-two { grid-template-columns: 1fr; }
  .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
