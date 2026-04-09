<script setup lang="ts">
import { loginSchema } from '@english/schemas';
import { ElMessage } from 'element-plus';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { resolveApiError } from '../api/http';
import VForm from '../components/form/VForm.vue';
import VInput from '../components/form/VInput.vue';
import { useAdminAuth } from '../composables/useAdminAuth';

interface FormExpose {
  submit: <T = Record<string, unknown>>() => Promise<T>;
}

const router = useRouter();
const route = useRoute();
const { loginWithPassword } = useAdminAuth();
const formRef = ref<FormExpose | null>(null);
const submitting = ref(false);
const redirectTarget = computed(() => {
  const redirect = route.query.redirect;
  return typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/dashboard';
});

async function submitLogin() {
  if (!formRef.value) return;

  try {
    submitting.value = true;
    const values = await formRef.value.submit<{ phone: string; password: string }>();
    await loginWithPassword(values.phone, values.password);
    ElMessage.success('登录成功');
    await router.replace(redirectTarget.value);
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    ElMessage.error(resolveApiError(error));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="admin-login-page">
    <div class="admin-login-card">
      <div class="admin-login-brand">
        <img src="/logo/xiaoniao-logo.png" alt="小鸟英语" class="admin-login-logo" />
        <div>
          <h1>后台登录</h1>
          <p>仅允许管理员账号进入管理后台。</p>
        </div>
      </div>

      <VForm
        ref="formRef"
        :schema="loginSchema"
        :initial-values="{ phone: '', password: '' }"
      >
        <VInput name="phone" label="手机号" placeholder="请输入管理员手机号" />
        <VInput name="password" label="密码" type="password" placeholder="请输入密码" />
      </VForm>

      <el-button type="primary" class="admin-login-submit" :loading="submitting" @click="submitLogin">
        登录后台
      </el-button>
    </div>
  </div>
</template>
