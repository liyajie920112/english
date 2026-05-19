<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { getLegalContent } from '../../api/auth';

const route = useRoute();
const docType = computed(() => (route.params.docType === 'privacy' ? 'privacy' : 'terms'));
const loading = ref(false);
const doc = ref<null | {
  title: string;
  version: string;
  content: string;
}>(null);

async function load() {
  loading.value = true;
  try {
    doc.value = await getLegalContent(docType.value);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(docType, load);
</script>

<template>
  <main class="legal-page">
    <section class="legal-card">
      <header class="legal-head">
        <h1>{{ doc?.title || (docType === 'privacy' ? '隐私政策' : '用户协议') }}</h1>
        <p v-if="doc?.version">版本：{{ doc.version }}</p>
      </header>
      <NSpin :show="loading">
        <article class="legal-content markdown-body" v-html="doc?.content || '暂无内容'"></article>
      </NSpin>
    </section>
  </main>
</template>

<style scoped>
.legal-page { min-height: 100vh; background: #f6f8fc; padding: 20px; }
.legal-card { margin: 0 auto; max-width: 980px; border-radius: 16px; background: #fff; padding: 24px; box-shadow: 0 8px 30px rgba(16, 24, 40, 0.06); }
.legal-head h1 { margin: 0; font-size: 28px; }
.legal-head p { margin: 8px 0 0; color: #667085; }
.legal-content { margin-top: 18px; color: #1f2937; white-space: pre-wrap; line-height: 1.75; font-size: 15px; }
.markdown-body :deep(h1),
.markdown-body :deep(h2),
.markdown-body :deep(h3) { margin: 18px 0 10px; line-height: 1.35; }
.markdown-body :deep(p) { margin: 8px 0; }
.markdown-body :deep(ul),
.markdown-body :deep(ol) { margin: 8px 0 8px 20px; }
.markdown-body :deep(li) { margin: 4px 0; }
.markdown-body :deep(blockquote) {
  margin: 10px 0;
  border-left: 3px solid #cbd5e1;
  padding-left: 10px;
  color: #475467;
}
.markdown-body :deep(code) {
  border-radius: 6px;
  background: #f2f4f7;
  padding: 2px 6px;
  font-size: 0.92em;
}
.markdown-body :deep(pre) {
  overflow: auto;
  border-radius: 10px;
  background: #101828;
  color: #f8fafc;
  padding: 12px;
}
</style>
