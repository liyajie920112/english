<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed } from 'vue';
import { useRouter } from 'vue-router';

const props = withDefaults(
  defineProps<{
    activeMenu?: 'market' | 'mine' | 'analysis' | 'archive' | 'arena' | 'settings';
  }>(),
  {
    activeMenu: 'market',
  },
);

const router = useRouter();
const logoSrc = '/logo/xiaoniao-logo.png';

function onLogoError(event: Event) {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.src.endsWith('/logo/xiaoniao-logo.svg')) return;
  img.src = '/logo/xiaoniao-logo.svg';
}

const menuItems = computed(() => [
  { key: 'home', label: '主页', route: '/', icon: 'solar:home-2-linear' },
  { key: 'mine', label: '我的课程包', icon: 'solar:book-bookmark-linear' },
  { key: 'analysis', label: '成长分析', icon: 'solar:chart-square-linear' },
  { key: 'market', label: '课程商城', route: '/', icon: 'solar:shop-linear' },
  { key: 'editor', label: '编辑端', icon: 'solar:pen-2-linear' },
  { key: 'settings', label: '设置', route: '/settings', icon: 'solar:settings-linear' },
]);

function onMenuClick(item: { key: string; route?: string }) {
  if (item.route) {
    router.push(item.route);
  }
}
</script>

<template>
  <div class="drawer lg:drawer-open min-h-screen bg-base-200">
    <input id="shell-drawer" type="checkbox" class="drawer-toggle" />

    <div class="drawer-content flex min-h-screen flex-col">
      <div class="navbar border-b border-base-300/60 bg-base-100/80 px-4 backdrop-blur lg:hidden">
        <div class="flex-1">
          <label for="shell-drawer" class="btn btn-ghost btn-sm gap-2 rounded-full normal-case">
            <Icon icon="solar:hamburger-menu-linear" class="text-lg" />
            菜单
          </label>
        </div>
        <div class="flex items-center gap-2">
          <div class="avatar">
            <div class="h-10 w-10 rounded-2xl bg-base-100 p-1">
              <img :src="logoSrc" alt="小鸟英语 Logo" @error="onLogoError" />
            </div>
          </div>
          <div>
            <p class="text-xs uppercase tracking-[0.32em] text-base-content/40">Xiao Niao</p>
            <p class="text-sm font-bold">小鸟英语</p>
          </div>
        </div>
      </div>

      <section class="flex-1 p-3 md:p-5">
        <slot />
      </section>
    </div>

    <div class="drawer-side z-40">
      <label for="shell-drawer" aria-label="close sidebar" class="drawer-overlay"></label>
      <aside class="flex min-h-full w-56 flex-col border-r border-base-300/70 bg-neutral text-neutral-content">
        <div class="px-4 py-4">
          <div class="flex items-center gap-3">
            <div class="avatar">
              <div class="h-11 w-11 rounded-2xl bg-base-100 p-1">
                <img :src="logoSrc" alt="小鸟英语 Logo" @error="onLogoError" />
              </div>
            </div>
            <div>
              <p class="text-[11px] uppercase tracking-[0.35em] text-white/40">Bird English</p>
              <h1 class="text-lg font-black tracking-tight">小鸟英语</h1>
            </div>
          </div>
          <p class="mt-3 text-xs leading-6 text-white/55">
            课程浏览、句子练习和主题设置。
          </p>
        </div>

        <div class="flex-1 px-3 py-2">
          <ul class="menu gap-1 p-0">
            <li v-for="item in menuItems" :key="item.key">
              <button
                type="button"
                class="inline-flex min-h-0 w-auto items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium transition hover:bg-white/8"
                :class="{
                  'bg-primary text-primary-content': activeMenu === item.key,
                  'text-white/72': activeMenu !== item.key,
                }"
                @click="onMenuClick(item)"
              >
                <Icon :icon="item.icon" class="text-lg" />
                <span>{{ item.label }}</span>
              </button>
            </li>
          </ul>
        </div>

        <div class="px-3 pb-3 pt-2">
          <div class="flex items-center gap-2 text-xs text-white/45">
            <Icon icon="solar:volume-loud-linear" class="text-base" />
            <span>沉浸式句子练习</span>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>
