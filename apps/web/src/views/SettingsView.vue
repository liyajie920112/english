<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import WebShell from '../components/WebShell.vue';
import { useAuth } from '../composables/useAuth';
import { useTheme, type ThemeMode } from '../composables/useTheme';

const { themeMode, resolvedTheme, setThemeMode } = useTheme();
const { currentUser, saveProfile } = useAuth();

const themeOptions: Array<{
  label: string;
  value: ThemeMode;
  description: string;
}> = [
  { label: '明亮模式', value: 'light', description: '适合白天使用，界面更清爽。' },
  { label: '暗黑模式', value: 'dark', description: '减少夜间刺眼感，练习页更沉浸。' },
  { label: '跟随系统', value: 'system', description: '自动跟随设备外观切换明暗主题。' },
];

const profileForm = ref({
  name: '',
  avatarUrl: '',
});
const saving = ref(false);
const message = ref('');
const messageType = ref<'success' | 'error'>('success');

watch(
  currentUser,
  (user) => {
    profileForm.value = {
      name: user?.name || '',
      avatarUrl: user?.avatarUrl || '',
    };
  },
  { immediate: true },
);

const displayAvatar = computed(
  () => profileForm.value.avatarUrl || currentUser.value?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(profileForm.value.name || currentUser.value?.name || 'Bird')}&background=f78631&color=fff`,
);

function updateTheme(mode: ThemeMode) {
  setThemeMode(mode);
}

async function submitProfile() {
  saving.value = true;
  message.value = '';

  try {
    await saveProfile({
      name: profileForm.value.name,
      avatarUrl: profileForm.value.avatarUrl || undefined,
    });
    messageType.value = 'success';
    message.value = '个人资料已保存';
  } catch (error: any) {
    messageType.value = 'error';
    message.value = error?.response?.data?.message || '保存失败，请稍后重试';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <WebShell active-menu="settings">
    <div class="mx-auto flex w-full max-w-[1320px] flex-col gap-4">
      <section class="app-panel overflow-hidden">
        <div class="grid gap-6 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:px-7 lg:py-6">
          <div>
            <div class="badge badge-primary badge-outline rounded-full">User Settings</div>
            <h1 class="mt-4 text-4xl font-black tracking-tight md:text-5xl">用户设置</h1>
            <p class="mt-3 max-w-3xl text-base leading-8 text-base-content/68">
              统一管理当前账号的资料与界面偏好。课程包、头像和主题设置现在都会跟随当前登录用户。
            </p>
          </div>
          <div class="rounded-[1.7rem] border border-base-300 bg-gradient-to-br from-primary/14 via-base-100 to-base-100 p-5 shadow-sm">
            <p class="text-sm text-base-content/55">当前外观</p>
            <p class="mt-3 text-3xl font-black">{{ resolvedTheme === 'dark' ? '暗黑模式' : '明亮模式' }}</p>
            <p class="mt-2 text-sm leading-6 text-base-content/65">{{ themeMode === 'system' ? '正在跟随系统设置' : '已手动固定当前主题' }}</p>
          </div>
        </div>
      </section>

      <section class="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <article class="app-panel p-5 lg:p-6">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="text-xs uppercase tracking-[0.28em] text-base-content/40">Profile</p>
              <h2 class="mt-2 text-3xl font-black tracking-tight">账号资料</h2>
              <p class="mt-2 text-base-content/65">昵称和头像会同步显示在右上角菜单及个人设置页中。</p>
            </div>
          </div>

          <div v-if="message" class="alert mt-5 text-sm" :class="messageType === 'success' ? 'alert-success' : 'alert-error'">
            <span>{{ message }}</span>
          </div>

          <div class="mt-6 flex items-center gap-4 rounded-[1.5rem] border border-base-300 bg-base-200/70 p-5">
            <div class="avatar">
              <div class="h-16 w-16 rounded-3xl border border-base-300 bg-base-100">
                <img :src="displayAvatar" alt="用户头像" class="object-cover" />
              </div>
            </div>
            <div>
              <p class="text-lg font-bold">{{ currentUser?.name }}</p>
              <p class="mt-1 text-sm leading-6 text-base-content/65">{{ currentUser?.email }}</p>
            </div>
          </div>

          <form class="mt-6 space-y-4" @submit.prevent="submitProfile">
            <label class="form-control w-full">
              <span class="label pb-2 text-sm font-semibold">用户名</span>
              <input v-model="profileForm.name" type="text" class="input input-bordered h-12 w-full rounded-2xl" placeholder="请输入用户名" />
            </label>
            <label class="form-control w-full">
              <span class="label pb-2 text-sm font-semibold">头像链接</span>
              <input v-model="profileForm.avatarUrl" type="url" class="input input-bordered h-12 w-full rounded-2xl" placeholder="可选，支持 https://..." />
            </label>
            <button type="submit" class="btn btn-primary h-12 rounded-2xl px-6 text-base" :class="saving ? 'btn-disabled' : ''">
              <span v-if="saving" class="loading loading-spinner loading-sm"></span>
              保存资料
            </button>
          </form>
        </article>

        <article class="app-panel p-5 lg:p-6">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="text-xs uppercase tracking-[0.28em] text-base-content/40">Appearance</p>
              <h2 class="mt-2 text-3xl font-black tracking-tight">主题模式</h2>
              <p class="mt-2 text-base-content/65">切换明亮、暗黑或跟随系统。选择会保存在本地，下次打开时直接恢复。</p>
            </div>
            <span class="badge badge-primary rounded-full border-none px-4 py-4 text-sm text-primary-content">
              {{ themeMode === 'system' ? '跟随系统' : themeMode === 'dark' ? '暗黑' : '明亮' }}
            </span>
          </div>

          <div class="mt-6 grid gap-3">
            <button
              v-for="item in themeOptions"
              :key="item.value"
              type="button"
              class="btn h-auto min-h-0 justify-between rounded-[1.4rem] border border-base-300 bg-base-200/60 px-5 py-5 text-left normal-case hover:border-primary/40 hover:bg-base-100"
              :class="themeMode === item.value ? '!border-primary bg-primary/10 shadow-md' : ''"
              @click="updateTheme(item.value)"
            >
              <span>
                <span class="block text-lg font-bold text-base-content">{{ item.label }}</span>
                <span class="mt-1 block whitespace-normal text-sm leading-6 text-base-content/65">{{ item.description }}</span>
              </span>
              <span
                class="inline-flex h-6 w-6 items-center justify-center rounded-full border-2"
                :class="themeMode === item.value ? 'border-primary bg-primary text-primary-content' : 'border-base-300 bg-base-100 text-transparent'"
              >
                ●
              </span>
            </button>
          </div>
        </article>
      </section>
    </div>
  </WebShell>
</template>
