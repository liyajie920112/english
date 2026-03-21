<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Icon } from '@iconify/vue';
import { studioApi } from '../api/studio';
import { resolveApiError } from '../api/http';
import type { PublishPreview } from '../api/types';

const route = useRoute();
const router = useRouter();
const draftCourseId = computed(() => Number(route.params.draftCourseId));

const loading = ref(true);
const publishing = ref(false);
const preview = ref<PublishPreview | null>(null);
const errorMessage = ref('');
const toast = ref('');

function showToast(message: string) {
  toast.value = message;
  window.setTimeout(() => {
    toast.value = '';
  }, 2200);
}

async function loadPreview() {
  loading.value = true;
  errorMessage.value = '';
  try {
    preview.value = await studioApi.previewPublish(draftCourseId.value);
  } catch (error) {
    errorMessage.value = resolveApiError(error);
  } finally {
    loading.value = false;
  }
}

async function publishDraft() {
  if (publishing.value) return;
  publishing.value = true;
  try {
    const result = await studioApi.publishDraft(draftCourseId.value);
    showToast(`已发布到正式课程：${result.courseTitle}`);
    await router.replace({ name: 'studio-editor', params: { draftCourseId: draftCourseId.value } });
  } catch (error) {
    errorMessage.value = resolveApiError(error);
  } finally {
    publishing.value = false;
  }
}

onMounted(loadPreview);
</script>

<template>
  <div class="studio-shell">
    <div class="studio-panel min-h-[calc(100vh-3rem)] p-6 md:p-8">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-base-300/60 pb-6">
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.3em] text-base-content/35">Publish preview</p>
          <h1 class="studio-title mt-2">发布预览</h1>
          <p class="studio-muted mt-3 max-w-3xl leading-7">发布会按课程整包覆盖正式内容。这里先检查句子总量、chunk 覆盖率，以及本次发布的基础差异。</p>
        </div>
        <div class="flex items-center gap-3">
          <button class="btn btn-ghost rounded-2xl" type="button" @click="router.push({ name: 'studio-editor', params: { draftCourseId } })">返回编辑</button>
          <button class="btn btn-primary rounded-2xl" type="button" :class="{ 'btn-disabled': publishing || !preview }" @click="publishDraft">
            {{ publishing ? '发布中...' : '确认发布' }}
          </button>
        </div>
      </div>

      <div v-if="errorMessage" class="alert alert-error mt-6 rounded-2xl text-sm">
        <Icon icon="solar:danger-circle-bold" class="text-lg" />
        <span>{{ errorMessage }}</span>
      </div>

      <div v-else-if="loading" class="flex h-[420px] items-center justify-center">
        <span class="loading loading-spinner loading-lg text-primary" />
      </div>

      <div v-else-if="preview" class="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_360px]">
        <section class="space-y-5">
          <div class="studio-subpanel p-5">
            <h2 class="text-2xl font-black text-base-content">{{ preview.title }}</h2>
            <div class="mt-4 grid gap-4 md:grid-cols-3">
              <div class="rounded-2xl border border-base-300/60 bg-base-100 px-4 py-4">
                <div class="text-sm text-base-content/52">草稿章节</div>
                <div class="mt-2 text-3xl font-black text-base-content">{{ preview.counts.chapterCount }}</div>
              </div>
              <div class="rounded-2xl border border-base-300/60 bg-base-100 px-4 py-4">
                <div class="text-sm text-base-content/52">草稿句子</div>
                <div class="mt-2 text-3xl font-black text-base-content">{{ preview.counts.sentenceCount }}</div>
              </div>
              <div class="rounded-2xl border border-base-300/60 bg-base-100 px-4 py-4">
                <div class="text-sm text-base-content/52">草稿故事</div>
                <div class="mt-2 text-3xl font-black text-base-content">{{ preview.counts.storyCount }}</div>
              </div>
            </div>
          </div>

          <div class="studio-subpanel p-5">
            <div class="flex items-center justify-between gap-3">
              <div>
                <h3 class="text-xl font-black text-base-content">chunk 覆盖率</h3>
                <p class="mt-1 text-sm text-base-content/52">未生成 chunk 不会阻塞发布，但能帮助我们快速评估课程的学习支架覆盖情况。</p>
              </div>
              <div class="radial-progress text-primary" :style="{ '--value': Math.round(preview.chunkCoverage.coverageRatio * 100) } as any" aria-valuenow="0" role="progressbar">
                {{ Math.round(preview.chunkCoverage.coverageRatio * 100) }}%
              </div>
            </div>
            <div class="mt-5 grid gap-4 md:grid-cols-3">
              <div class="rounded-2xl bg-base-200/45 px-4 py-4">
                <div class="text-sm text-base-content/52">总句子数</div>
                <div class="mt-2 text-2xl font-black text-base-content">{{ preview.chunkCoverage.totalSentenceCount }}</div>
              </div>
              <div class="rounded-2xl bg-base-200/45 px-4 py-4">
                <div class="text-sm text-base-content/52">已生成 chunk</div>
                <div class="mt-2 text-2xl font-black text-success">{{ preview.chunkCoverage.withChunkCount }}</div>
              </div>
              <div class="rounded-2xl bg-base-200/45 px-4 py-4">
                <div class="text-sm text-base-content/52">未生成 chunk</div>
                <div class="mt-2 text-2xl font-black text-warning">{{ preview.chunkCoverage.withoutChunkCount }}</div>
              </div>
            </div>
          </div>

          <div class="studio-subpanel p-5">
            <h3 class="text-xl font-black text-base-content">发布差异</h3>
            <div class="mt-5 grid gap-4 md:grid-cols-2">
              <div class="rounded-2xl border border-base-300/60 bg-base-100 px-4 py-4">
                <div class="text-sm text-base-content/52">当前正式章节数</div>
                <div class="mt-2 text-2xl font-black text-base-content">{{ preview.diff.currentChapterCount }}</div>
              </div>
              <div class="rounded-2xl border border-base-300/60 bg-base-100 px-4 py-4">
                <div class="text-sm text-base-content/52">发布后章节数</div>
                <div class="mt-2 text-2xl font-black text-base-content">{{ preview.diff.nextChapterCount }}</div>
              </div>
              <div class="rounded-2xl border border-base-300/60 bg-base-100 px-4 py-4">
                <div class="text-sm text-base-content/52">当前正式句子数</div>
                <div class="mt-2 text-2xl font-black text-base-content">{{ preview.diff.currentSentenceCount }}</div>
              </div>
              <div class="rounded-2xl border border-base-300/60 bg-base-100 px-4 py-4">
                <div class="text-sm text-base-content/52">发布后句子数</div>
                <div class="mt-2 text-2xl font-black text-base-content">{{ preview.diff.nextSentenceCount }}</div>
              </div>
            </div>
          </div>
        </section>

        <aside class="space-y-5">
          <div class="studio-subpanel p-5">
            <h3 class="text-xl font-black text-base-content">发布检查清单</h3>
            <div class="mt-4 space-y-3 text-sm">
              <div class="flex items-center justify-between rounded-2xl bg-base-200/45 px-4 py-3">
                <span>缺少中文翻译</span>
                <span class="font-black">{{ preview.checklist.missingChineseCount }}</span>
              </div>
              <div class="flex items-center justify-between rounded-2xl bg-base-200/45 px-4 py-3">
                <span>缺少 chunk</span>
                <span class="font-black">{{ preview.checklist.missingChunkCount }}</span>
              </div>
            </div>
            <p class="mt-4 text-sm leading-7 text-base-content/52">v1 不会因为这些缺口阻塞发布，但这里会帮助我们在发布前做最后一次教研检查。</p>
          </div>

          <div class="studio-subpanel p-5">
            <h3 class="text-xl font-black text-base-content">发布目标</h3>
            <p class="mt-3 text-sm leading-7 text-base-content/58">
              {{ preview.publishedCourseTitle ? `本次会覆盖正式课程：${preview.publishedCourseTitle}` : '当前草稿还没有绑定正式课程，发布时会创建一门新的正式课程。' }}
            </p>
          </div>
        </aside>
      </div>
    </div>

    <div v-if="toast" class="toast toast-top toast-end z-[100]">
      <div class="alert alert-success rounded-2xl">
        <span>{{ toast }}</span>
      </div>
    </div>
  </div>
</template>
