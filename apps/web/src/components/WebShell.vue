<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import UserSettingsModal from './UserSettingsModal.vue';
import { useAuth } from '../composables/useAuth';
import { useTheme, type ThemeMode } from '../composables/useTheme';

const props = withDefaults(
  defineProps<{
    activeMenu?: string;
    contentClass?: string;
  }>(),
  {
    activeMenu: 'mine',
    contentClass: '',
  },
);

const router = useRouter();
const { themeMode, setThemeMode, resolvedTheme } = useTheme();
const { currentUser, logoutUser } = useAuth();
const logoSrc = '/logo/xiaoniao-logo.png';
const logoTextSrc = computed(() =>
  resolvedTheme.value === 'dark' ? '/logo/xiaoniao-text-white.png' : '/logo/xiaoniao-text-black.png',
);
const profileMenuOpen = ref(false);
const settingsModalOpen = ref(false);
const mobileMenuRef = ref<HTMLElement | null>(null);
const mobileTriggerRef = ref<HTMLElement | null>(null);
const sidebarCollapsed = ref(false);

const profileActions = [
  { label: '个人主页', icon: 'solar:user-circle-linear', route: '/home' },
  { label: '设置', icon: 'solar:settings-linear', action: 'open-settings' },
  { label: '升级会员', icon: 'solar:crown-minimalistic-linear' },
  { label: '邀请有礼', icon: 'solar:user-plus-linear' },
  { label: '兑换码', icon: 'solar:gift-linear' },
  { label: '更新日志', icon: 'solar:document-text-linear' },
  { label: '帮助文档', icon: 'solar:book-2-linear', external: true },
];

const themeItems: Array<{ value: ThemeMode; icon: string; label: string }> = [
  { value: 'system', icon: 'solar:monitor-linear', label: '跟随系统' },
  { value: 'light', icon: 'solar:sun-2-linear', label: '明亮模式' },
  { value: 'dark', icon: 'solar:moon-linear', label: '暗黑模式' },
];

const userAvatar = computed(
  () => currentUser.value?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.value?.name || 'Bird')}&background=f78631&color=fff`,
);

const userDisplayName = computed(() => currentUser.value?.name || '学习者');
const userHandle = computed(() => {
  const phone = currentUser.value?.phone?.trim();
  if (phone) return `@${phone}`;
  return '@guest';
});
const desktopSidebarWidthClass = computed(() => (sidebarCollapsed.value ? 'w-[76px]' : 'w-[186px]'));

function onLogoError(event: Event) {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.src.endsWith('/logo/xiaoniao-logo.svg')) return;
  img.src = '/logo/xiaoniao-logo.svg';
}

const menuSections = computed(() => [
  {
    title: '',
    items: [
      { key: 'home', label: '主页', route: '/home', icon: 'solar:home-2-linear' },
      { key: 'mine', label: '我的课程包', route: '/mine', icon: 'solar:folder-with-files-linear' },
      { key: 'analysis', label: '成长分析', icon: 'solar:chart-square-linear', badge: 'NEW' },
      { key: 'market', label: '课程广场', route: '/plaza', icon: 'solar:shop-2-linear' },
      { key: 'ranking', label: '排行榜', icon: 'solar:ranking-linear' },
    ],
  },
  {
    title: '学习档案',
    items: [
      { key: 'mastery', label: '掌握列表', icon: 'solar:checklist-minimalistic-linear' },
      { key: 'review', label: '复习本', route: '/review-book', icon: 'solar:notebook-bookmark-linear' },
      { key: 'vocab', label: '生词本', icon: 'solar:book-bookmark-linear' },
    ],
  },
]);

function onMenuClick(item: { route?: string; key?: string }) {
  if (item.key === 'settings') {
    profileMenuOpen.value = false;
    settingsModalOpen.value = true;
    return;
  }

  if (!item.route) return;
  profileMenuOpen.value = false;
  router.push(item.route);
}

function onProfileActionClick(item: { route?: string; external?: boolean; action?: string }) {
  profileMenuOpen.value = false;

  if (item.action === 'open-settings') {
    settingsModalOpen.value = true;
    return;
  }

  if (item.route) {
    router.push(item.route);
    return;
  }

  if (item.external && typeof window !== 'undefined') {
    window.open('https://daisyui.com/', '_blank', 'noopener,noreferrer');
  }
}

async function handleLogout() {
  profileMenuOpen.value = false;
  await logoutUser();
  router.replace('/auth');
}

function toggleProfileMenu() {
  profileMenuOpen.value = !profileMenuOpen.value;
}

function closeProfileMenu() {
  profileMenuOpen.value = false;
}

function isInsideMenu(target: Node) {
  return [mobileMenuRef.value, mobileTriggerRef.value].some((node) => node?.contains(target));
}

function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target;
  if (!(target instanceof Node) || !profileMenuOpen.value) return;
  if (isInsideMenu(target)) return;
  closeProfileMenu();
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closeProfileMenu();
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown);
  document.addEventListener('keydown', onDocumentKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown);
  document.removeEventListener('keydown', onDocumentKeydown);
});
</script>

<template>
  <div class="drawer lg:drawer-open min-h-screen bg-base-200">
    <input id="shell-drawer" type="checkbox" class="drawer-toggle" />

    <div class="drawer-content flex h-screen min-h-0 flex-col overflow-hidden bg-base-100">
      <div class="navbar h-[56px] min-h-[56px] border-b border-base-300/70 bg-base-100 px-4 lg:hidden">
        <div class="navbar-start">
          <label for="shell-drawer" class="btn btn-ghost btn-sm btn-circle">
            <Icon icon="solar:hamburger-menu-linear" class="text-lg" />
          </label>
        </div>
        <div class="navbar-center">
          <div class="flex items-center gap-2">
            <div class="avatar">
              <div class="w-9 rounded-md bg-base-200/55 p-1">
                <img :src="logoSrc" alt="小鸟英语 Logo" @error="onLogoError" />
              </div>
            </div>
            <img
              :src="logoTextSrc"
              alt="小鸟英语文字"
              class="h-5 w-auto object-contain"
            />
          </div>
        </div>
        <div class="navbar-end">
          <div class="relative">
            <div ref="mobileTriggerRef" role="button" class="avatar cursor-pointer" tabindex="0" @click="toggleProfileMenu">
              <div class="w-9 rounded-full">
                <img :src="userAvatar" alt="用户头像" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        v-show="profileMenuOpen"
        ref="mobileMenuRef"
        class="fixed right-3 top-16 z-[160] w-[16rem] rounded-lg border border-base-300/80 bg-base-100 shadow-none lg:hidden"
      >
        <div class="border-b border-base-300/70 px-3.5 py-3.5">
          <div class="flex items-center gap-3">
            <div class="avatar">
              <div class="w-10 rounded-full">
                <img :src="userAvatar" alt="用户头像" />
              </div>
            </div>
            <div>
              <h3 class="text-lg font-black tracking-tight">{{ userDisplayName }}</h3>
              <p class="mt-0.5 text-sm font-semibold text-base-content/46">{{ userHandle }}</p>
            </div>
          </div>
        </div>

        <ul class="menu w-full gap-0.5 px-2 py-2">
          <li v-for="item in profileActions" :key="item.label">
            <button
              type="button"
              class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content shadow-none hover:bg-base-300/65 hover:text-base-content"
              @click="onProfileActionClick(item)"
            >
              <Icon :icon="item.icon" class="text-lg text-base-content/75" />
              <span class="flex-1">{{ item.label }}</span>
              <Icon v-if="item.external" icon="solar:square-arrow-right-up-linear" class="text-base text-base-content/40" />
            </button>
          </li>
        </ul>

        <div class="border-t border-base-300/70 px-3.5 py-3">
          <p class="text-xs font-semibold text-base-content/42">偏好设置</p>
          <div class="mt-3 flex items-center justify-between gap-3">
            <div>
              <h4 class="text-sm font-bold text-base-content">主题</h4>
            </div>
            <div class="join rounded-full border border-base-300 bg-base-100 p-1">
              <button
                v-for="item in themeItems"
                :key="item.value"
                type="button"
              class="btn join-item btn-ghost btn-xs rounded-full border-0 px-2"
                :class="themeMode === item.value ? 'bg-base-100 text-primary shadow-none' : 'text-base-content/55'"
                :title="item.label"
                @click="setThemeMode(item.value)"
              >
                <Icon :icon="item.icon" class="text-base" />
              </button>
            </div>
          </div>
        </div>

        <div class="border-t border-base-300/70 p-2">
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content shadow-none hover:bg-base-300/65 hover:text-base-content"
            @click="handleLogout"
          >
            <Icon icon="solar:logout-2-linear" class="text-lg text-base-content/75" />
            <span>退出登录</span>
          </button>
        </div>
      </div>

      <main class="flex-1 min-h-0 overflow-hidden p-3" :class="props.contentClass">
        <div class="app-content-card h-full min-h-0 overflow-y-auto overflow-x-hidden">
          <slot />
        </div>
      </main>

      <UserSettingsModal :open="settingsModalOpen" @close="settingsModalOpen = false" />

    </div>

    <div class="drawer-side z-40">
      <label for="shell-drawer" aria-label="close sidebar" class="drawer-overlay"></label>
      <aside
        class="flex h-screen flex-col overflow-hidden bg-base-100 transition-[width] duration-200 ease-out"
        :class="desktopSidebarWidthClass"
      >
        <div class="shrink-0 px-4 pb-2.5 pt-4">
          <div class="flex items-center gap-3">
            <img
              :src="logoSrc"
              alt="小鸟英语 Logo"
              class="h-[40px] w-[40px] object-contain"
              @error="onLogoError"
            />
            <div v-if="!sidebarCollapsed">
              <img
                :src="logoTextSrc"
                alt="小鸟英语文字"
                class="h-7 w-auto object-contain"
              />
            </div>
          </div>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          <template v-for="section in menuSections" :key="section.title || section.items[0]?.key">
            <div class="menu menu-md w-full gap-1 rounded-box bg-transparent p-0">
              <div v-if="section.title && !sidebarCollapsed" class="menu-title px-3 pb-1 pt-2.5 text-[11px] font-semibold text-base-content/38">
                {{ section.title }}
              </div>
              <ul class="menu w-full gap-1 rounded-box bg-transparent p-0">
                <li v-for="item in section.items" :key="item.key">
                  <button
                    type="button"
                    class="flex !w-full items-center rounded-xl border px-3 py-2.5 text-sm font-semibold shadow-none transition"
                    :class="activeMenu === item.key
                      ? 'menu-active border-primary/25 bg-primary/10 text-primary shadow-none'
                      : 'border-transparent text-base-content/68 hover:border-base-300/80 hover:bg-base-100'"
                    :title="sidebarCollapsed ? item.label : undefined"
                    :aria-label="item.label"
                    @click="onMenuClick(item)"
                  >
                    <Icon :icon="item.icon" class="shrink-0 text-lg" :class="sidebarCollapsed ? 'mx-auto' : ''" />
                    <span v-if="!sidebarCollapsed" class="flex-1 text-left">{{ item.label }}</span>
                    <span
                      v-if="item.badge && !sidebarCollapsed"
                      class="badge border-none px-2 text-[11px]"
                      :class="item.badge === 'NEW' ? 'badge-error text-white' : 'badge-primary text-primary-content'"
                    >
                      {{ item.badge }}
                    </span>
                  </button>
                </li>
              </ul>
            </div>
          </template>
        </div>

        <div class="shrink-0 border-t border-base-300/70 px-2 py-2">
          <div
            class="flex items-center rounded-xl border border-base-300/70 bg-base-100/70 px-2.5 py-2"
            :class="sidebarCollapsed ? 'justify-center' : 'gap-2.5'"
          >
            <div class="avatar">
              <div class="w-9 rounded-full">
                <img :src="userAvatar" alt="用户头像" />
              </div>
            </div>
            <div v-if="!sidebarCollapsed" class="min-w-0 flex-1">
              <p class="truncate text-sm font-bold text-base-content">{{ userDisplayName }}</p>
              <p class="truncate text-xs text-base-content/55">{{ userHandle }}</p>
            </div>
          </div>
          <div class="mt-2 grid gap-1">
            <button
              type="button"
              class="flex w-full items-center rounded-lg border border-transparent px-2.5 py-2 text-left text-sm font-semibold text-base-content/75 shadow-none transition hover:border-base-300/80 hover:bg-base-100"
              :class="sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5'"
              :title="sidebarCollapsed ? '设置' : undefined"
              @click="settingsModalOpen = true"
            >
              <Icon icon="solar:settings-linear" class="text-lg" />
              <span v-if="!sidebarCollapsed">设置</span>
            </button>
            <button
              type="button"
              class="flex w-full items-center rounded-lg border border-transparent px-2.5 py-2 text-left text-sm font-semibold text-base-content/75 shadow-none transition hover:border-base-300/80 hover:bg-base-100"
              :class="sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5'"
              :title="sidebarCollapsed ? '退出登录' : undefined"
              @click="handleLogout"
            >
              <Icon icon="solar:logout-2-linear" class="text-lg" />
              <span v-if="!sidebarCollapsed">退出登录</span>
            </button>
          </div>
        </div>

      </aside>
    </div>
  </div>
</template>

<style scoped>
.app-content-card {
  /* WebShell 页面统一滚动宿主：页面主内容不要再单独包主滚动容器。 */
  width: 100%;
  box-sizing: border-box;
  padding: 20px;
  border-radius: 12px;
  background: #edf2f8;
  border: 0;
  box-shadow: none;
}

:global(:root[data-theme='dark'] .app-content-card) {
  background: var(--color-base-200);
  border: 0;
  box-shadow: none;
}
</style>
