<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Icon } from '@iconify/vue';
import { useStudioAuth } from '../composables/useStudioAuth';
import { resolveApiError } from '../api/http';

const route = useRoute();
const router = useRouter();
const { loginWithPassword } = useStudioAuth();

const email = ref('');
const password = ref('');
const loading = ref(false);
const errorMessage = ref('');

async function submit() {
  if (loading.value) return;
  loading.value = true;
  errorMessage.value = '';

  try {
    await loginWithPassword(email.value, password.value);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/drafts';
    await router.replace(redirect);
  } catch (error) {
    errorMessage.value = resolveApiError(error);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="studio-shell flex min-h-screen items-center justify-center">
    <div class="studio-panel w-full max-w-[520px] p-8 md:p-10">
      <div class="mb-8 flex items-center gap-4">
        <div class="flex h-14 w-14 items-center justify-center rounded-[1.2rem] bg-primary/12 text-primary">
          <Icon icon="solar:pen-new-round-bold" class="text-3xl" />
        </div>
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.35em] text-base-content/35">Course Studio</p>
          <h1 class="mt-2 text-3xl font-black tracking-tight text-base-content">课程智能编辑台</h1>
        </div>
      </div>

      <p class="mb-8 max-w-md text-sm leading-7 text-base-content/58">
        登录后，我们会直接带你进入课程草稿工作区。这里专门负责 AI 拆句、知识点解析、批量导入和整包发布。
      </p>

      <form class="space-y-5" @submit.prevent="submit">
        <label class="form-control gap-2">
          <span class="label-text font-semibold text-base-content/72">管理员邮箱</span>
          <input v-model="email" class="input input-bordered h-12 rounded-2xl" type="email" autocomplete="username" placeholder="请输入后台管理员邮箱" />
        </label>
        <label class="form-control gap-2">
          <span class="label-text font-semibold text-base-content/72">密码</span>
          <input v-model="password" class="input input-bordered h-12 rounded-2xl" type="password" autocomplete="current-password" placeholder="请输入密码" />
        </label>

        <div v-if="errorMessage" class="alert alert-error rounded-2xl text-sm">
          <Icon icon="solar:danger-circle-bold" class="text-lg" />
          <span>{{ errorMessage }}</span>
        </div>

        <button class="btn btn-primary h-12 w-full rounded-2xl text-base font-black" :class="{ 'btn-disabled': loading }" type="submit">
          <span v-if="loading" class="loading loading-spinner loading-sm" />
          <span>{{ loading ? '登录中...' : '进入智能编辑台' }}</span>
        </button>
      </form>
    </div>
  </div>
</template>
