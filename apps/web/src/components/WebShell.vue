<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import { useTheme, type ThemeMode } from '../composables/useTheme';
import UserSettingsModal from './UserSettingsModal.vue';

const props = withDefaults(
  defineProps<{
    activeMenu?: string;
    contentClass?: string;
  }>(),
  {
    activeMenu: 'mine',
    contentClass: 'flex-1 overflow-x-hidden p-3 md:p-4 xl:p-5',
  },
);

const router = useRouter();
const { themeMode, setThemeMode } = useTheme();
const { currentUser, logoutUser } = useAuth();
const logoSrc = '/logo/xiaoniao-logo.png';
const profileMenuOpen = ref(false);
const settingsModalOpen = ref(false);
const desktopMenuRef = ref<HTMLElement | null>(null);
const desktopTriggerRef = ref<HTMLElement | null>(null);
const mobileMenuRef = ref<HTMLElement | null>(null);
const mobileTriggerRef = ref<HTMLElement | null>(null);

const profileActions = [
  { label: '个人主页', icon: 'solar:user-circle-linear', route: '/home' },
  { label: '设置', icon: 'solar:settings-linear', action: 'settings' },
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
  const email = currentUser.value?.email;
  if (!email) return '@guest';
  return `@${email.split('@')[0]}`;
});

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
      { key: 'editor', label: '编辑端', icon: 'solar:pen-new-square-linear' },
    ],
  },
  {
    title: '社区',
    items: [
      { key: 'notice', label: '消息通知', icon: 'solar:bell-linear' },
      { key: 'feed', label: '动态广场', icon: 'solar:chat-round-dots-linear' },
      { key: 'groups', label: '学习小组', icon: 'solar:users-group-rounded-linear' },
    ],
  },
  {
    title: '学习档案',
    items: [
      { key: 'mastery', label: '掌握列表', icon: 'solar:checklist-minimalistic-linear' },
      { key: 'review', label: '复习本', icon: 'solar:notebook-bookmark-linear', badge: '30' },
      { key: 'mistakes', label: '错题本', icon: 'solar:document-text-linear' },
      { key: 'vocab', label: '生词本', icon: 'solar:book-bookmark-linear' },
    ],
  },
  {
    title: '竞技场',
    items: [
      { key: 'duel', label: 'PK 对战', icon: 'solar:bolt-circle-linear' },
      { key: 'ranking', label: '排行榜', icon: 'solar:ranking-linear' },
    ],
  },
  {
    title: '',
    items: [{ key: 'settings', label: '设置', icon: 'solar:settings-linear' }],
  },
]);

function onMenuClick(item: { route?: string; key?: string }) {
  if (item.key === 'settings') {
    profileMenuOpen.value = false;
    settingsModalOpen.value = true;
    return;
  }
  if (item.route) {
    profileMenuOpen.value = false;
    router.push(item.route);
  }
}

function onProfileActionClick(item: { route?: string; external?: boolean; action?: string }) {
  profileMenuOpen.value = false;

  if (item.action === 'settings') {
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

function closeSettingsModal() {
  settingsModalOpen.value = false;
}

function isInsideMenu(target: Node) {
  return [desktopMenuRef.value, desktopTriggerRef.value, mobileMenuRef.value, mobileTriggerRef.value].some((node) =>
    node?.contains(target),
  );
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
  <div class="drawer lg:drawer-open min-h-screen bg-base-200/70">
    <input id="shell-drawer" type="checkbox" class="drawer-toggle" />

    <div class="drawer-content flex min-h-screen flex-col">
      <div class="navbar h-[60px] min-h-[60px] border-b border-base-300/70 bg-base-100/88 px-4 backdrop-blur lg:hidden">
        <div class="navbar-start">
          <label for="shell-drawer" class="btn btn-ghost btn-sm btn-circle">
            <Icon icon="solar:hamburger-menu-linear" class="text-lg" />
          </label>
        </div>
        <div class="navbar-center">
          <div class="flex items-center gap-2">
            <div class="avatar">
              <div class="w-9 rounded-xl bg-base-100 p-1 shadow-sm">
                <img :src="logoSrc" alt="小鸟英语 Logo" @error="onLogoError" />
              </div>
            </div>
            <span class="text-sm font-black tracking-tight">小鸟英语</span>
          </div>
        </div>
        <div class="navbar-end">
          <div class="relative">
            <div ref="mobileTriggerRef" role="button" class="avatar cursor-pointer" tabindex="0" @click="toggleProfileMenu">
              <div class="w-9 rounded-full ring ring-base-300 ring-offset-2 ring-offset-base-100">
                <img :src="userAvatar" alt="用户头像" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <header class="hidden h-[60px] border-b border-base-300/70 bg-base-100/88 backdrop-blur lg:block">
        <div class="navbar h-[60px] min-h-0 px-5 py-0 xl:px-6">
          <div class="navbar-start">
            <div class="breadcrumbs text-sm text-base-content/45">
              <ul>
                <li><a>小鸟英语</a></li>
                <li><a>学习空间</a></li>
              </ul>
            </div>
          </div>
          <div class="navbar-end gap-2.5">
            <button type="button" class="btn btn-ghost h-10 min-h-0 rounded-2xl border border-base-300 bg-base-100 px-4 text-sm font-medium">
              推广赚佣金
            </button>
            <button type="button" class="btn btn-ghost h-10 min-h-0 rounded-2xl border border-base-300 bg-base-100 px-4 text-sm font-medium">
              建议反馈
            </button>
            <div class="flex h-10 items-center gap-3 rounded-2xl border border-base-300 bg-base-100 px-4 text-sm text-base-content/65">
              <span class="inline-flex items-center gap-1 font-semibold text-warning">
                <Icon icon="solar:medal-star-linear" class="text-base" />
                0
              </span>
              <span class="h-4 w-px bg-base-300"></span>
              <span class="inline-flex items-center gap-1 font-semibold text-info">
                <Icon icon="solar:diamonds-linear" class="text-base" />
                0
              </span>
            </div>
            <div class="relative">
              <div ref="desktopTriggerRef" role="button" class="avatar cursor-pointer" tabindex="0" @click="toggleProfileMenu">
                <div class="w-11 rounded-full ring ring-primary/18 ring-offset-2 ring-offset-base-100">
                  <img :src="userAvatar" alt="用户头像" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div
        v-show="profileMenuOpen"
        ref="mobileMenuRef"
        class="fixed right-3 top-16 z-[160] w-[16rem] rounded-2xl border border-base-300 bg-base-100 shadow-2xl lg:hidden"
      >
        <div class="border-b border-base-300/70 px-3.5 py-3.5">
          <div class="flex items-center gap-3">
            <div class="avatar">
              <div class="w-10 rounded-full ring ring-primary/15 ring-offset-2 ring-offset-base-100">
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
              class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content shadow-none hover:bg-base-200/70"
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
            <div class="join rounded-lg border border-base-300 bg-base-200/70 p-1">
              <button
                v-for="item in themeItems"
                :key="item.value"
                type="button"
                class="btn join-item btn-ghost btn-xs rounded-md border-0 px-2"
                :class="themeMode === item.value ? 'bg-base-100 text-primary shadow-sm' : 'text-base-content/55'"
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
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content shadow-none hover:bg-base-200/70"
            @click="handleLogout"
          >
            <Icon icon="solar:logout-2-linear" class="text-lg text-base-content/75" />
            <span>退出登录</span>
          </button>
        </div>
      </div>

      <div
        v-show="profileMenuOpen"
        ref="desktopMenuRef"
        class="fixed right-8 top-[5.25rem] z-[160] hidden w-[16rem] rounded-2xl border border-base-300 bg-base-100 shadow-2xl lg:block"
      >
        <div class="border-b border-base-300/70 px-3.5 py-3.5">
          <div class="flex items-center gap-3">
            <div class="avatar">
              <div class="w-10 rounded-full ring ring-primary/15 ring-offset-2 ring-offset-base-100">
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
              class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content shadow-none hover:bg-base-200/70"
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
            <div class="join rounded-lg border border-base-300 bg-base-200/70 p-1">
              <button
                v-for="item in themeItems"
                :key="item.value"
                type="button"
                class="btn join-item btn-ghost btn-xs rounded-md border-0 px-2"
                :class="themeMode === item.value ? 'bg-base-100 text-primary shadow-sm' : 'text-base-content/55'"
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
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content shadow-none hover:bg-base-200/70"
            @click="handleLogout"
          >
            <Icon icon="solar:logout-2-linear" class="text-lg text-base-content/75" />
            <span>退出登录</span>
          </button>
        </div>
      </div>

      <main :class="props.contentClass">
        <slot />
      </main>

      <UserSettingsModal :open="settingsModalOpen" @close="closeSettingsModal" />
    </div>

    <div class="drawer-side z-40">
      <label for="shell-drawer" aria-label="close sidebar" class="drawer-overlay"></label>
      <aside class="flex h-screen w-60 flex-col overflow-hidden border-r border-base-300/70 bg-base-100">
        <div class="shrink-0 px-4 pb-2.5 pt-4">
          <div class="flex items-center gap-3">
            <div class="avatar">
              <div class="w-11 rounded-2xl bg-base-100 p-1 shadow-sm ring ring-base-300/70">
                <img :src="logoSrc" alt="小鸟英语 Logo" @error="onLogoError" />
              </div>
            </div>
            <div>
              <p class="text-[11px] uppercase tracking-[0.35em] text-base-content/35">Bird Club</p>
              <h1 class="text-xl font-black tracking-tight">小鸟英语</h1>
            </div>
          </div>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          <template v-for="section in menuSections" :key="section.title || section.items[0]?.key">
            <div class="menu menu-md w-full gap-1 rounded-box bg-transparent p-0">
              <div v-if="section.title" class="menu-title px-3 pb-1 pt-2.5 text-[11px] font-semibold text-base-content/38">
                {{ section.title }}
              </div>
              <ul class="menu w-full gap-1 rounded-box bg-transparent p-0">
                <li v-for="item in section.items" :key="item.key">
                  <button
                    type="button"
                    class="flex !w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold shadow-none transition"
                    :class="activeMenu === item.key
                      ? 'menu-active bg-base-200 text-base-content shadow-none'
                      : 'text-base-content/68 hover:bg-base-200/70'"
                    @click="onMenuClick(item)"
                  >
                    <Icon :icon="item.icon" class="text-lg" />
                    <span class="flex-1 text-left">{{ item.label }}</span>
                    <span
                      v-if="item.badge"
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

      </aside>
    </div>
  </div>
</template>
