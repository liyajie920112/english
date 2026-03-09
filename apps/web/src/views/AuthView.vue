<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuth } from '../composables/useAuth';

const router = useRouter();
const route = useRoute();
const { loginWithPassword, registerWithPassword } = useAuth();

const mode = ref<'login' | 'register'>('login');
const pending = ref(false);
const errorMessage = ref('');

const loginForm = ref({
  email: 'student@example.com',
  password: '123456',
});

const registerForm = ref({
  name: '',
  email: '',
  password: '',
  avatarUrl: '',
});

const redirectTo = computed(() => {
  const redirect = route.query.redirect;
  return typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/';
});

async function submitLogin() {
  pending.value = true;
  errorMessage.value = '';
  try {
    await loginWithPassword(loginForm.value.email, loginForm.value.password);
    router.replace(redirectTo.value);
  } catch (error: any) {
    errorMessage.value = error?.response?.data?.message || '登录失败，请检查邮箱和密码';
  } finally {
    pending.value = false;
  }
}

async function submitRegister() {
  pending.value = true;
  errorMessage.value = '';
  try {
    await registerWithPassword({
      name: registerForm.value.name,
      email: registerForm.value.email,
      password: registerForm.value.password,
      avatarUrl: registerForm.value.avatarUrl || undefined,
    });
    router.replace(redirectTo.value);
  } catch (error: any) {
    errorMessage.value = error?.response?.data?.message || '注册失败，请稍后重试';
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-base-200 px-4 py-8 md:px-6">
    <div class="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl gap-6 lg:grid-cols-[minmax(0,1.1fr)_440px]">
      <section class="hidden overflow-hidden rounded-[2rem] border border-base-300 bg-base-100 shadow-sm lg:flex lg:flex-col lg:justify-between">
        <div class="p-8 xl:p-10">
          <div class="inline-flex items-center gap-3 rounded-full border border-base-300 bg-base-100 px-4 py-2 text-sm font-semibold">
            <img src="/logo/xiaoniao-logo.png" alt="小鸟英语" class="h-8 w-8 rounded-full object-cover" />
            小鸟英语
          </div>
          <h1 class="mt-8 max-w-xl text-5xl font-black leading-tight tracking-[-0.05em] text-base-content xl:text-6xl">
            登录后开始管理你的课程包与练习进度
          </h1>
          <p class="mt-5 max-w-2xl text-base leading-8 text-base-content/65 xl:text-lg">
            课程广场展示全部课程。你开始学习的内容会自动加入我的课程包，资料与主题偏好也会绑定到当前账号。
          </p>
        </div>

        <div class="grid gap-4 border-t border-base-300/70 bg-base-200/40 p-8 xl:grid-cols-3 xl:p-10">
          <article class="rounded-[1.6rem] border border-base-300 bg-base-100 p-5 shadow-sm">
            <Icon icon="solar:folder-with-files-linear" class="text-3xl text-primary" />
            <h2 class="mt-4 text-xl font-black">课程包同步</h2>
            <p class="mt-2 text-sm leading-7 text-base-content/60">学习过的课程自动加入，跨设备继续练习。</p>
          </article>
          <article class="rounded-[1.6rem] border border-base-300 bg-base-100 p-5 shadow-sm">
            <Icon icon="solar:shield-user-linear" class="text-3xl text-secondary" />
            <h2 class="mt-4 text-xl font-black">用户资料</h2>
            <p class="mt-2 text-sm leading-7 text-base-content/60">头像、昵称与个人设置统一维护。</p>
          </article>
          <article class="rounded-[1.6rem] border border-base-300 bg-base-100 p-5 shadow-sm">
            <Icon icon="solar:palette-linear" class="text-3xl text-accent" />
            <h2 class="mt-4 text-xl font-black">主题偏好</h2>
            <p class="mt-2 text-sm leading-7 text-base-content/60">明亮、暗黑和跟随系统都能记住。</p>
          </article>
        </div>
      </section>

      <section class="card border border-base-300 bg-base-100 shadow-sm">
        <div class="card-body p-6 md:p-8">
          <div class="tabs tabs-boxed w-fit rounded-2xl bg-base-200 p-1">
            <button
              type="button"
              class="tab rounded-xl px-5 text-sm font-semibold"
              :class="mode === 'login' ? 'tab-active !bg-base-100 !text-primary shadow-sm' : ''"
              @click="mode = 'login'"
            >
              登录
            </button>
            <button
              type="button"
              class="tab rounded-xl px-5 text-sm font-semibold"
              :class="mode === 'register' ? 'tab-active !bg-base-100 !text-primary shadow-sm' : ''"
              @click="mode = 'register'"
            >
              注册
            </button>
          </div>

          <div class="mt-6">
            <h2 class="text-3xl font-black tracking-tight text-base-content">
              {{ mode === 'login' ? '欢迎回来' : '创建学习账号' }}
            </h2>
            <p class="mt-2 text-sm leading-7 text-base-content/60">
              {{ mode === 'login' ? '默认测试账号已预填：student@example.com / 123456' : '注册后会自动登录，并从当前账号开始记录学习课程。' }}
            </p>
          </div>

          <div v-if="errorMessage" class="alert alert-error mt-5 text-sm">
            <Icon icon="solar:danger-triangle-linear" class="text-lg" />
            <span>{{ errorMessage }}</span>
          </div>

          <form v-if="mode === 'login'" class="mt-6 space-y-4" @submit.prevent="submitLogin">
            <label class="form-control w-full">
              <span class="label pb-2 text-sm font-semibold">邮箱</span>
              <input v-model="loginForm.email" type="email" class="input input-bordered h-12 w-full rounded-2xl" placeholder="请输入邮箱" />
            </label>
            <label class="form-control w-full">
              <span class="label pb-2 text-sm font-semibold">密码</span>
              <input v-model="loginForm.password" type="password" class="input input-bordered h-12 w-full rounded-2xl" placeholder="请输入密码" />
            </label>
            <button type="submit" class="btn btn-primary mt-2 h-12 w-full rounded-2xl text-base" :class="pending ? 'btn-disabled' : ''">
              <span v-if="pending" class="loading loading-spinner loading-sm"></span>
              登录并进入学习空间
            </button>
          </form>

          <form v-else class="mt-6 space-y-4" @submit.prevent="submitRegister">
            <label class="form-control w-full">
              <span class="label pb-2 text-sm font-semibold">用户名</span>
              <input v-model="registerForm.name" type="text" class="input input-bordered h-12 w-full rounded-2xl" placeholder="请输入用户名" />
            </label>
            <label class="form-control w-full">
              <span class="label pb-2 text-sm font-semibold">邮箱</span>
              <input v-model="registerForm.email" type="email" class="input input-bordered h-12 w-full rounded-2xl" placeholder="请输入邮箱" />
            </label>
            <label class="form-control w-full">
              <span class="label pb-2 text-sm font-semibold">密码</span>
              <input v-model="registerForm.password" type="password" class="input input-bordered h-12 w-full rounded-2xl" placeholder="不少于 6 位" />
            </label>
            <label class="form-control w-full">
              <span class="label pb-2 text-sm font-semibold">头像链接</span>
              <input v-model="registerForm.avatarUrl" type="url" class="input input-bordered h-12 w-full rounded-2xl" placeholder="可选" />
            </label>
            <button type="submit" class="btn btn-primary mt-2 h-12 w-full rounded-2xl text-base" :class="pending ? 'btn-disabled' : ''">
              <span v-if="pending" class="loading loading-spinner loading-sm"></span>
              注册并开始使用
            </button>
          </form>
        </div>
      </section>
    </div>
  </div>
</template>
