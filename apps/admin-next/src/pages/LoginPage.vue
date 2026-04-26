<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useMessage } from 'naive-ui';
import { useAuthStore } from '@/stores/auth';
import { resolveApiError } from '@/api/http';

const route = useRoute();
const router = useRouter();
const message = useMessage();
const auth = useAuthStore();
const loading = ref(false);
const form = reactive({ account: '', password: '' });

async function submit() {
  if (!form.account.trim() || !form.password.trim()) {
    message.warning('请输入账号和密码');
    return;
  }
  loading.value = true;
  try {
    await auth.login(form.account.trim(), form.password);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard';
    await router.replace(redirect);
  } catch (error) {
    message.error(resolveApiError(error));
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="login-page">
    <section class="login-hero">
      <p class="kicker">Admin Next</p>
      <h1>把课程生产变成一张干净的工作台。</h1>
      <p>面向课程编辑、教研和运营的新版后台，遵循 DESIGN.md 的暖中性极简规范。</p>
    </section>

    <section class="login-card page-card">
      <img src="/logo/logo_new_94.png" alt="小鸟英语" />
      <h2>登录后台</h2>
      <p>使用管理员账号进入课程内容系统。</p>
      <NForm class="login-form" @submit.prevent="submit">
        <NFormItem label="账号">
          <NInput v-model:value="form.account" size="large" placeholder="手机号" />
        </NFormItem>
        <NFormItem label="密码">
          <NInput v-model:value="form.password" size="large" type="password" show-password-on="click" placeholder="请输入密码" @keyup.enter="submit" />
        </NFormItem>
        <NButton type="primary" size="large" block :loading="loading" @click="submit">登录</NButton>
      </NForm>
    </section>
  </main>
</template>

<style scoped>
.login-page {
  display: grid;
  min-height: 100vh;
  grid-template-columns: minmax(0, 1.1fr) 420px;
  gap: 48px;
  align-items: center;
  background: linear-gradient(135deg, #fff 0%, #f6f5f4 62%, #f2f9ff 100%);
  padding: 64px clamp(24px, 7vw, 120px);
}

.login-hero h1 {
  max-width: 760px;
  margin: 14px 0 0;
  font-size: clamp(42px, 6vw, 72px);
  font-weight: 700;
  letter-spacing: -2px;
  line-height: 1;
}

.login-hero p:not(.kicker) {
  max-width: 560px;
  margin: 20px 0 0;
  color: var(--admin-muted);
  font-size: 18px;
  line-height: 1.7;
}

.login-card {
  padding: 34px;
}

.login-card img {
  width: 48px;
  height: 48px;
  object-fit: contain;
}

.login-card h2 {
  margin: 18px 0 0;
  font-size: 26px;
  letter-spacing: -0.625px;
}

.login-card p {
  margin: 8px 0 26px;
  color: var(--admin-muted);
}

.login-form :deep(.n-form-item) {
  margin-bottom: 14px;
}

@media (max-width: 900px) {
  .login-page {
    grid-template-columns: 1fr;
  }
}
</style>
