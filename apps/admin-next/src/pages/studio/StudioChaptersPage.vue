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
const form = reactive({ title: '', description: '', order: 1 });

const courses = useQuery({ queryKey: ['courses'], queryFn: () => courseApi.list() });
const course = computed(() => (courses.data.value || []).find((item) => item.publicId === coursePublicId.value));
const courseId = computed(() => course.value?.id || 0);
const chapters = useQuery({ queryKey: ['studio-chapters', courseId], queryFn: () => chapterApi.list(courseId.value), enabled: computed(() => Boolean(courseId.value)) });
const chapterRows = computed(() => chapters.data.value || []);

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
      <NButton type="primary" @click="openCreate"><template #icon><Icon icon="lucide:plus" /></template>新增章节</NButton>
    </header>

    <div class="chapter-grid">
      <article v-for="chapter in chapterRows" :key="chapter.id" class="chapter-card page-card">
        <span>{{ String(chapter.order).padStart(2, '0') }}</span>
        <h3>{{ chapter.title }}</h3>
        <div class="chapter-status-row">
          <NTag size="small" :type="(chapter.securePublishStatus || 0) === 1 ? 'success' : 'warning'" round>
            {{ (chapter.securePublishStatus || 0) === 1 ? '密文已发布' : '密文未发布' }}
          </NTag>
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
  </section>
</template>

<style scoped>
.chapters-page { display: grid; gap: 18px; }
.chapter-hero { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 18px; padding: 24px; }
.chapter-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.chapter-card { display: grid; gap: 12px; padding: 18px; }
.chapter-card > span { display: grid; width: 42px; height: 42px; place-items: center; border-radius: 10px; background: #f2f9ff; color: var(--admin-blue); font-weight: 700; }
.chapter-card h3 { margin: 0; font-size: 18px; }
.chapter-status-row { display: flex; justify-content: flex-start; }
.chapter-card p { min-height: 44px; margin: 0; color: var(--admin-muted); line-height: 1.6; }
.chapter-card div, .modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
.form-modal { max-width: 520px; }
</style>
