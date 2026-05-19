<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getLegalCurrent, submitLegalConsent } from '../../api/auth';
import { useAuth } from '../../composables/useAuth';

const route = useRoute();
const router = useRouter();
const { setLegalStatus } = useAuth();

const loading = ref(false);
const submitting = ref(false);
const errorText = ref('');
const agreed = ref(false);
const docs = ref<{
  terms: { id: number; version: string; title: string; content: string } | null;
  privacy: { id: number; version: string; title: string; content: string } | null;
}>({
  terms: null,
  privacy: null,
});

const canSubmit = computed(() => agreed.value && !!docs.value.terms && !!docs.value.privacy);

async function load() {
  loading.value = true;
  errorText.value = '';
  try {
    docs.value = await getLegalCurrent();
  } catch (error: any) {
    errorText.value = String(error?.message || '加载协议失败，请稍后重试');
  } finally {
    loading.value = false;
  }
}

async function submit() {
  errorText.value = '';
  if (!canSubmit.value || !docs.value.terms || !docs.value.privacy) {
    errorText.value = '请先阅读并同意用户协议与隐私政策';
    return;
  }
  submitting.value = true;
  try {
    const versionsByType: Record<string, string> = {};
    if (docs.value.terms?.version) versionsByType.terms = docs.value.terms.version;
    if (docs.value.privacy?.version) versionsByType.privacy = docs.value.privacy.version;
    const res = await submitLegalConsent({
      versionsByType,
    });
    setLegalStatus(res.legalStatus);
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect ? route.query.redirect : '/home';
    await router.replace(redirect);
  } catch (error: any) {
    errorText.value = String(error?.message || '提交失败，请重试');
  } finally {
    submitting.value = false;
  }
}

onMounted(load);
</script>

<template>
  <main class="consent-page">
    <section class="consent-card">
      <h1>协议已更新，请重新同意后继续使用</h1>
      <p class="desc">为保障你的权益，请阅读并同意最新版本的《用户协议》和《隐私政策》。</p>

      <NSpin :show="loading">
        <div class="doc-grid">
          <article class="doc-item">
            <header>
              <h3>用户协议</h3>
              <span>{{ docs.terms?.version || '-' }}</span>
            </header>
            <div class="markdown-body" v-html="docs.terms?.content || '暂无内容'"></div>
          </article>
          <article class="doc-item">
            <header>
              <h3>隐私政策</h3>
              <span>{{ docs.privacy?.version || '-' }}</span>
            </header>
            <div class="markdown-body" v-html="docs.privacy?.content || '暂无内容'"></div>
          </article>
        </div>
      </NSpin>

      <div class="checks">
        <label><input v-model="agreed" type="checkbox" /> 我已阅读并同意《用户协议》与《隐私政策》</label>
      </div>

      <p v-if="errorText" class="error">{{ errorText }}</p>
      <NButton type="primary" block :disabled="!canSubmit" :loading="submitting" @click="submit">
        同意并继续
      </NButton>
    </section>
  </main>
</template>

<style scoped>
.consent-page { min-height: 100vh; display: grid; place-items: center; background: #f4f7fb; padding: 20px; }
.consent-card { width: min(940px, 100%); border-radius: 18px; background: #fff; padding: 26px; box-shadow: 0 10px 36px rgba(16, 24, 40, 0.08); display: grid; gap: 14px; }
.consent-card h1 { margin: 0; font-size: 28px; }
.desc { margin: 0; color: #667085; }
.doc-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.doc-item { border: 1px solid #e4e7ec; border-radius: 12px; padding: 12px; min-height: 220px; max-height: 320px; overflow: auto; }
.doc-item header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.doc-item h3 { margin: 0; font-size: 16px; }
.markdown-body :deep(p) { margin: 6px 0; color: #344054; font-size: 13px; line-height: 1.6; }
.markdown-body :deep(ul),
.markdown-body :deep(ol) { margin: 6px 0 6px 18px; color: #344054; font-size: 13px; line-height: 1.6; }
.markdown-body :deep(code) { border-radius: 6px; background: #f2f4f7; padding: 2px 5px; font-size: 12px; }
.markdown-body :deep(pre) { overflow: auto; border-radius: 8px; background: #101828; color: #f8fafc; padding: 10px; font-size: 12px; }
.checks { display: grid; gap: 8px; color: #101828; }
.checks label { display: inline-flex; align-items: center; gap: 8px; }
.error { margin: 0; color: #dc2626; }
@media (max-width: 900px) {
  .doc-grid { grid-template-columns: 1fr; }
}
</style>
