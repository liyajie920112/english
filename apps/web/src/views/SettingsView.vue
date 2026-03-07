<script setup lang="ts">
import WebShell from '../components/WebShell.vue';
import { useTheme, type ThemeMode } from '../composables/useTheme';

const { themeMode, resolvedTheme, setThemeMode } = useTheme();

const themeOptions: Array<{
  label: string;
  value: ThemeMode;
  description: string;
}> = [
  { label: '明亮模式', value: 'light', description: '适合白天使用，界面更清爽。' },
  { label: '暗黑模式', value: 'dark', description: '减少夜间刺眼感，练习页更沉浸。' },
  { label: '跟随系统', value: 'system', description: '自动跟随设备外观切换明暗主题。' },
];

function updateTheme(mode: ThemeMode) {
  setThemeMode(mode);
}
</script>

<template>
  <WebShell active-menu="settings">
    <div class="mx-auto flex w-full max-w-[1320px] flex-col gap-4">
      <section class="app-panel overflow-hidden">
        <div class="grid gap-6 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_260px] lg:px-7 lg:py-6">
          <div>
            <div class="badge badge-primary badge-outline rounded-full">User Settings</div>
            <h1 class="mt-4 text-4xl font-black tracking-tight md:text-5xl">用户设置</h1>
            <p class="mt-3 max-w-3xl text-base leading-8 text-base-content/68">
              在这里统一管理界面偏好。当前先开放主题模式，后续可以继续承载账号、通知和学习偏好设置。
            </p>
          </div>
          <div class="rounded-[1.7rem] border border-base-300 bg-gradient-to-br from-primary/14 via-base-100 to-base-100 p-5 shadow-sm">
            <p class="text-sm text-base-content/55">当前外观</p>
            <p class="mt-3 text-3xl font-black">{{ resolvedTheme === 'dark' ? '暗黑模式' : '明亮模式' }}</p>
            <p class="mt-2 text-sm leading-6 text-base-content/65">{{ themeMode === 'system' ? '正在跟随系统设置' : '已手动固定当前主题' }}</p>
          </div>
        </div>
      </section>

      <section class="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_420px]">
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

        <article class="app-panel p-5 lg:p-6">
          <p class="text-xs uppercase tracking-[0.28em] text-base-content/40">Profile</p>
          <h2 class="mt-2 text-3xl font-black tracking-tight">账号信息</h2>
          <div class="mt-6 flex items-center gap-4 rounded-[1.5rem] border border-base-300 bg-base-200/70 p-5">
            <div class="avatar placeholder">
              <div class="h-16 w-16 rounded-3xl bg-primary/15 text-2xl font-black text-primary">鸟</div>
            </div>
            <div>
              <p class="text-lg font-bold">小鸟英语学习者</p>
              <p class="mt-1 text-sm leading-6 text-base-content/65">当前版本暂未接入独立账号中心，这里先承载本地设置能力。</p>
            </div>
          </div>
          <div class="mt-4 rounded-[1.5rem] border border-dashed border-base-300 px-5 py-4 text-sm leading-6 text-base-content/60">
            后续可继续扩展通知偏好、默认音标模式、练习页快捷键提示等设置项。
          </div>
        </article>
      </section>
    </div>
  </WebShell>
</template>
