<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useMessage } from 'naive-ui';
import { chapterApi, courseApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type { Chapter } from '@/api/types';

const route = useRoute();
const message = useMessage();
const queryClient = useQueryClient();
const coursePublicId = computed(() => String(route.params.coursePublicId || ''));
const showForm = ref(false);
const editing = ref<Chapter | null>(null);
const mergeVisible = ref(false);
const form = reactive({ title: '', description: '', order: 1 });
const mergeForm = reactive({
  targetChapterId: null as number | null,
  sourceChapterIds: [] as number[],
});

const courses = useQuery({ queryKey: ['courses'], queryFn: () => courseApi.list() });
const course = computed(() => (courses.data.value || []).find((item) => item.publicId === coursePublicId.value));
const courseId = computed(() => course.value?.id || 0);
const chapters = useQuery({ queryKey: ['studio-chapters', courseId], queryFn: () => chapterApi.list(courseId.value), enabled: computed(() => Boolean(courseId.value)) });
const chapterRows = computed(() =>
  (chapters.data.value || []).map((item) => ({
    ...item,
    sentenceCount: item.sentenceCount ?? item._count?.sentences ?? 0,
  })),
);
const mergeTargetOptions = computed(() =>
  chapterRows.value.map((item) => ({
    label: `#${String(item.order).padStart(2, '0')} ${item.title}`,
    value: item.id,
  })),
);
const mergeSourceRows = computed(() =>
  chapterRows.value.filter((item) => item.id !== mergeForm.targetChapterId),
);
const mergePreviewTarget = computed(() => chapterRows.value.find((item) => item.id === mergeForm.targetChapterId) || null);
const mergePreviewSources = computed(() => chapterRows.value.filter((item) => mergeForm.sourceChapterIds.includes(item.id)));
const mergePreviewSentenceCount = computed(() => mergePreviewSources.value.reduce((sum, item) => sum + (item.sentenceCount || 0), 0));
const mergeCanSubmit = computed(() => Boolean(mergeForm.targetChapterId) && mergeForm.sourceChapterIds.length > 0);

const saveMutation = useMutation({
  mutationFn: () => {
    const payload = { ...form, courseId: courseId.value };
    return editing.value ? chapterApi.update(editing.value.id, payload) : chapterApi.create(payload);
  },
  onSuccess: async () => {
    message.success(editing.value ? '章节已更新' : '章节已创建');
    showForm.value = false;
    await queryClient.invalidateQueries({ queryKey: ['studio-chapters'] });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const mergeMutation = useMutation({
  mutationFn: () =>
    chapterApi.merge({
      targetChapterId: Number(mergeForm.targetChapterId),
      sourceChapterIds: mergeForm.sourceChapterIds,
    }),
  onSuccess: async (result) => {
    message.success(`已将 ${result.sourceChapterTitles.join('、')} 合并到 ${result.targetChapterTitle}`);
    mergeVisible.value = false;
    resetMergeForm();
    await queryClient.invalidateQueries({ queryKey: ['studio-chapters'] });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

function openCreate() {
  editing.value = null;
  Object.assign(form, { title: '', description: '', order: (chapters.data.value?.length || 0) + 1 });
  showForm.value = true;
}

function openEdit(item: Chapter) {
  editing.value = item;
  Object.assign(form, { title: item.title, description: item.description || '', order: item.order });
  showForm.value = true;
}

function resetMergeForm() {
  mergeForm.targetChapterId = null;
  mergeForm.sourceChapterIds = [];
}

function updateMergeTargetChapter(chapterId: number | null) {
  mergeForm.targetChapterId = chapterId;
  if (chapterId == null) return;
  mergeForm.sourceChapterIds = mergeForm.sourceChapterIds.filter((item) => item !== chapterId);
}

function openMerge() {
  resetMergeForm();
  mergeVisible.value = true;
}

function closeMerge() {
  if (mergeMutation.isPending.value) return;
  mergeVisible.value = false;
  resetMergeForm();
}

function toggleMergeSource(chapterId: number, checked: boolean) {
  if (checked) {
    if (!mergeForm.sourceChapterIds.includes(chapterId)) {
      mergeForm.sourceChapterIds = [...mergeForm.sourceChapterIds, chapterId];
    }
    return;
  }
  mergeForm.sourceChapterIds = mergeForm.sourceChapterIds.filter((item) => item !== chapterId);
}
</script>

<template>
  <section class="chapters-page">
    <header class="chapter-hero page-card">
      <NButton text @click="$router.push('/studio')"><template #icon><Icon icon="lucide:chevron-left" /></template>返回课程</NButton>
      <div>
        <p class="kicker">Chapter Studio</p>
        <h2 class="page-title">{{ course?.title || '章节工作台' }}</h2>
        <p class="page-subtitle">按章节组织内容生产，点击章节进入句子编辑。</p>
      </div>
      <div class="hero-actions">
        <NButton secondary :disabled="chapterRows.length < 2" @click="openMerge">
          <template #icon><Icon icon="lucide:merge" /></template>
          合并章节
        </NButton>
        <NButton type="primary" @click="openCreate"><template #icon><Icon icon="lucide:plus" /></template>新增章节</NButton>
      </div>
    </header>

    <div class="chapter-grid">
      <article v-for="chapter in chapterRows" :key="chapter.id" class="chapter-card page-card">
        <span>{{ String(chapter.order).padStart(2, '0') }}</span>
        <h3>{{ chapter.title }}</h3>
        <div class="chapter-status-row">
          <NTag size="small" :type="(chapter.securePublishStatus || 0) === 1 ? 'success' : 'warning'" round>
            {{ (chapter.securePublishStatus || 0) === 1 ? '密文已发布' : '密文未发布' }}
          </NTag>
          <NTag size="small" round>{{ chapter.sentenceCount || 0 }} 句</NTag>
        </div>
        <p>{{ chapter.description || '暂无章节描述' }}</p>
        <div>
          <NButton size="small" secondary @click="openEdit(chapter)">编辑</NButton>
          <NButton size="small" type="primary" :disabled="!chapter.publicId" @click="$router.push(`/studio/courses/${coursePublicId}/chapters/${chapter.publicId}`)">进入</NButton>
        </div>
      </article>
    </div>

    <NModal v-model:show="showForm" preset="card" :title="editing ? '编辑章节' : '新增章节'" class="form-modal">
      <NForm label-placement="top">
        <NFormItem label="章节标题"><NInput v-model:value="form.title" /></NFormItem>
        <NFormItem label="排序"><NInputNumber v-model:value="form.order" :min="0" /></NFormItem>
        <NFormItem label="章节描述"><NInput v-model:value="form.description" type="textarea" :rows="4" /></NFormItem>
      </NForm>
      <template #footer><div class="modal-actions"><NButton @click="showForm = false">取消</NButton><NButton type="primary" :loading="saveMutation.isPending.value" @click="saveMutation.mutate()">保存</NButton></div></template>
    </NModal>

    <NModal v-model:show="mergeVisible" preset="card" title="合并章节" class="merge-modal" :mask-closable="false">
      <div class="merge-layout">
        <div class="merge-intro">
          <p>把一个或多个源章节的句子追加到目标章节末尾，合并后源章节会自动删除。</p>
        </div>

        <NForm label-placement="top">
          <NFormItem label="目标章节">
            <NSelect
              :value="mergeForm.targetChapterId"
              :options="mergeTargetOptions"
              placeholder="选择要保留的目标章节"
              clearable
              @update:value="updateMergeTargetChapter"
            />
          </NFormItem>

          <NFormItem label="源章节">
            <div class="merge-source-list">
              <label v-for="chapter in mergeSourceRows" :key="chapter.id" class="merge-source-row">
                <NCheckbox
                  :checked="mergeForm.sourceChapterIds.includes(chapter.id)"
                  @update:checked="toggleMergeSource(chapter.id, $event)"
                />
                <div class="merge-source-meta">
                  <strong>#{{ String(chapter.order).padStart(2, '0') }} {{ chapter.title }}</strong>
                  <span>{{ chapter.sentenceCount || 0 }} 句</span>
                </div>
              </label>
              <div v-if="!mergeSourceRows.length" class="merge-empty">当前课程至少需要 2 个章节才能合并。</div>
            </div>
          </NFormItem>
        </NForm>

        <div class="merge-preview">
          <h4>合并预览</h4>
          <p v-if="mergePreviewTarget">
            目标章节：<strong>{{ mergePreviewTarget.title }}</strong>
          </p>
          <p v-else>目标章节：请选择</p>
          <p>源章节：{{ mergePreviewSources.length ? mergePreviewSources.map((item) => item.title).join('、') : '未选择' }}</p>
          <p>将迁移句子：{{ mergePreviewSentenceCount }} 句</p>
          <p>源章节处理：自动删除</p>
        </div>
      </div>

      <template #footer>
        <div class="modal-actions">
          <NButton @click="closeMerge">取消</NButton>
          <NButton type="primary" :disabled="!mergeCanSubmit" :loading="mergeMutation.isPending.value" @click="mergeMutation.mutate()">
            确认合并
          </NButton>
        </div>
      </template>
    </NModal>
  </section>
</template>

<style scoped>
.chapters-page { display: grid; gap: 18px; }
.chapter-hero { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 18px; padding: 24px; }
.hero-actions { display: flex; gap: 10px; }
.chapter-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.chapter-card { display: grid; gap: 12px; padding: 18px; }
.chapter-card > span { display: grid; width: 42px; height: 42px; place-items: center; border-radius: 10px; background: #f2f9ff; color: var(--admin-blue); font-weight: 700; }
.chapter-card h3 { margin: 0; font-size: 18px; }
.chapter-status-row { display: flex; justify-content: flex-start; gap: 8px; flex-wrap: wrap; }
.chapter-card p { min-height: 44px; margin: 0; color: var(--admin-muted); line-height: 1.6; }
.chapter-card div, .modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
.form-modal { max-width: 520px; }
.merge-modal { max-width: 620px; }
.merge-layout { display: grid; gap: 16px; }
.merge-intro { padding: 14px 16px; border-radius: 12px; background: #f6faff; color: var(--admin-muted); line-height: 1.6; }
.merge-intro p { margin: 0; }
.merge-source-list { display: grid; gap: 10px; max-height: 260px; overflow: auto; padding-right: 4px; }
.merge-source-row { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; align-items: center; padding: 12px 14px; border: 1px solid #e7edf5; border-radius: 12px; background: #fff; cursor: pointer; }
.merge-source-meta { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
.merge-source-meta strong { font-size: 14px; }
.merge-source-meta span { color: var(--admin-muted); font-size: 13px; white-space: nowrap; }
.merge-preview { padding: 14px 16px; border-radius: 12px; background: #fff8ef; border: 1px solid #ffe1bb; display: grid; gap: 6px; }
.merge-preview h4, .merge-preview p { margin: 0; }
.merge-empty { padding: 16px; border: 1px dashed #d5dfeb; border-radius: 12px; color: var(--admin-muted); text-align: center; }
</style>
