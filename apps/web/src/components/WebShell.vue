<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import UserSettingsModal from './UserSettingsModal.vue';
import { useAuth } from '../composables/useAuth';
import { useAppVersionNotifier } from '../composables/useAppVersionNotifier';
import { useTheme, type ThemeMode } from '../composables/useTheme';
import { getMembershipTierLabel } from '../config/membership';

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
const { hasUpdate, refreshToLatest } = useAppVersionNotifier();
const logoSrc = '/logo/xiaoniao-logo.png';
const logoTextSrc = computed(() =>
  resolvedTheme.value === 'dark' ? '/logo/xiaoniao-text-white.png' : '/logo/xiaoniao-text-black.png',
);
const profileMenuOpen = ref(false);
const settingsModalOpen = ref(false);
const logoutConfirmOpen = ref(false);
const logoutPending = ref(false);
const mobileMenuRef = ref<HTMLElement | null>(null);
const mobileTriggerRef = ref<HTMLElement | null>(null);
const desktopMenuRef = ref<HTMLElement | null>(null);
const desktopTriggerRef = ref<HTMLElement | null>(null);
const sidebarCollapsed = ref(false);

const themeItems: Array<{ value: ThemeMode; icon: string; label: string }> = [
  { value: 'system', icon: 'solar:monitor-linear', label: '跟随系统' },
  { value: 'light', icon: 'solar:sun-2-linear', label: '明亮模式' },
  { value: 'dark', icon: 'solar:moon-linear', label: '暗黑模式' },
];

const userAvatar = computed(
  () => currentUser.value?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.value?.name || 'Bird')}&background=f78631&color=fff`,
);

const userDisplayName = computed(() => currentUser.value?.name || '学习者');
const userTier = computed<'FREE' | 'VIP' | 'PERMANENT_VIP'>(() => {
  const user = currentUser.value as Record<string, unknown> | null;
  if (!user) return 'FREE';

  const permanentVip =
    user.isPermanentVip ??
    user.permanentVip ??
    user.vipPermanent ??
    user.vipLifetime ??
    user.isLifetimeVip ??
    user.membershipPermanent;
  if (permanentVip === true) return 'PERMANENT_VIP';

  const vipExpireRaw =
    user.vipExpireAt ??
    user.vipExpiresAt ??
    user.vipExpiredAt ??
    user.vipEndAt ??
    user.membershipExpireAt ??
    user.membershipExpiresAt;
  if (typeof vipExpireRaw === 'string' || typeof vipExpireRaw === 'number') {
    const expireAt = new Date(vipExpireRaw).getTime();
    if (Number.isFinite(expireAt) && expireAt > Date.now()) return 'VIP';
    return 'FREE';
  }

  const rawLevel = user.userLevel ?? user.membershipLevel ?? user.memberLevel ?? user.plan ?? user.tier ?? user.level ?? null;
  if (typeof rawLevel === 'string' && rawLevel.trim().toUpperCase().includes('VIP')) return 'VIP';

  if (typeof user.isVip === 'boolean') return user.isVip ? 'VIP' : 'FREE';
  return 'FREE';
});
const userTierLabel = computed(() => {
  return getMembershipTierLabel(userTier.value);
});
const desktopSidebarWidthClass = computed(() => (sidebarCollapsed.value ? 'w-[76px]' : 'w-[186px]'));

type MenuItem = {
  key: string;
  label: string;
  icon: string;
  route?: string;
  badge?: string;
};

type MenuSection = {
  title?: string;
  divider?: boolean;
  items: MenuItem[];
};

function onLogoError(event: Event) {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.src.endsWith('/logo/xiaoniao-logo.svg')) return;
  img.src = '/logo/xiaoniao-logo.svg';
}

const menuSections = computed<MenuSection[]>(() => [
  {
    title: '',
    items: [
      { key: 'home', label: '主页', route: '/home', icon: 'solar:home-2-linear' },
      { key: 'mine', label: '我的课程', route: '/mine', icon: 'solar:folder-with-files-linear' },
      { key: 'market', label: '课程商店', route: '/plaza', icon: 'solar:shop-2-linear' },
    ],
  },
  {
    divider: true,
    items: [
      { key: 'review', label: '复习本', route: '/review-book', icon: 'solar:notebook-bookmark-linear' },
    ],
  },
]);

function onMenuClick(item: MenuItem) {
  if (item.key === 'settings') {
    profileMenuOpen.value = false;
    settingsModalOpen.value = true;
    return;
  }

  if (!item.route) return;
  profileMenuOpen.value = false;
  router.push(item.route);
}

function openSettingsFromProfileMenu() {
  profileMenuOpen.value = false;
  settingsModalOpen.value = true;
}

function openProfileCenter() {
  profileMenuOpen.value = false;
  router.push({ name: 'profile' });
}

function requestLogout() {
  profileMenuOpen.value = false;
  logoutConfirmOpen.value = true;
}

function closeLogoutConfirm() {
  if (logoutPending.value) return;
  logoutConfirmOpen.value = false;
}

async function confirmLogout() {
  if (logoutPending.value) return;
  logoutPending.value = true;
  await logoutUser();
  logoutPending.value = false;
  logoutConfirmOpen.value = false;
  await router.replace('/login');
}

function toggleProfileMenu() {
  profileMenuOpen.value = !profileMenuOpen.value;
}

function closeProfileMenu() {
  profileMenuOpen.value = false;
}

function isInsideMenu(target: Node) {
  return [mobileMenuRef.value, mobileTriggerRef.value, desktopMenuRef.value, desktopTriggerRef.value].some((node) =>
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

      <div v-if="hasUpdate" class="app-version-banner">
        <div class="flex min-w-0 items-center gap-2">
          <Icon icon="solar:refresh-circle-linear" class="text-base" />
          <span class="truncate text-sm font-semibold">发现新版本，请刷新页面获取最新功能</span>
        </div>
        <button type="button" class="btn btn-xs rounded-lg border-0 bg-white/90 text-[#d86b4d] hover:bg-white" @click="refreshToLatest">
          立即刷新
        </button>
      </div>

      <div
        v-show="profileMenuOpen"
        ref="mobileMenuRef"
        class="fixed right-3 top-16 z-[160] w-[16rem] rounded-lg border border-base-300/80 bg-base-100 shadow-lg lg:hidden"
      >
        <div class="border-b border-base-300/70 px-3.5 py-3.5">
          <div class="flex items-center gap-3">
            <div class="avatar">
              <div class="w-10 rounded-full">
                <img :src="userAvatar" alt="用户头像" />
              </div>
            </div>
            <div class="min-w-0">
              <h3 class="truncate text-base font-bold tracking-tight">{{ userDisplayName }}</h3>
              <p class="mt-1">
                <span class="user-tier-badge" :class="userTier === 'PERMANENT_VIP' ? 'tier-permanent' : userTier === 'VIP' ? 'tier-vip' : 'tier-free'">
                  {{ userTierLabel }}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div class="p-2">
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content shadow-none hover:bg-base-300/65 hover:text-base-content"
            @click="openProfileCenter"
          >
            <Icon icon="solar:user-circle-linear" class="text-lg text-base-content/75" />
            <span>个人中心</span>
          </button>
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content shadow-none hover:bg-base-300/65 hover:text-base-content"
            @click="openSettingsFromProfileMenu"
          >
            <Icon icon="solar:settings-linear" class="text-lg text-base-content/75" />
            <span>设置</span>
          </button>
        </div>

        <div class="border-t border-base-300/70 p-2">
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-error shadow-none hover:bg-error/10"
            @click="requestLogout"
          >
            <Icon icon="solar:logout-2-linear" class="text-lg" />
            <span>退出登录</span>
          </button>
        </div>

        <div class="border-t border-base-300/70 px-3.5 py-3">
          <div class="flex items-center gap-2 rounded-xl bg-base-200/55 p-1.5">
            <button
              v-for="item in themeItems"
              :key="item.value"
              type="button"
              class="theme-icon-btn"
              :class="{ active: themeMode === item.value }"
              :title="item.label"
              :aria-label="item.label"
              @click="setThemeMode(item.value)"
            >
              <Icon :icon="item.icon" />
            </button>
          </div>
        </div>
      </div>

      <main class="flex-1 min-h-0 overflow-hidden p-3" :class="props.contentClass">
        <div class="app-content-card h-full min-h-0 overflow-y-auto overflow-x-hidden">
          <slot />
        </div>
      </main>

      <UserSettingsModal :open="settingsModalOpen" @close="settingsModalOpen = false" />

      <div v-if="logoutConfirmOpen" class="modal modal-open z-[170]">
        <div class="modal-box max-w-sm rounded-xl border border-base-300 bg-base-100 p-5 shadow-xl">
          <div class="flex items-start gap-3">
            <span class="logout-confirm-icon">
              <Icon icon="solar:logout-2-linear" />
            </span>
            <div class="min-w-0">
              <h3 class="text-lg font-bold text-base-content">确认退出登录？</h3>
              <p class="mt-2 text-sm leading-6 text-base-content/62">
                退出后需要重新登录才能继续学习，当前浏览器中的主题偏好会保留。
              </p>
            </div>
          </div>
          <div class="mt-5 flex justify-end gap-2">
            <button type="button" class="btn btn-ghost btn-sm rounded-lg" :disabled="logoutPending" @click="closeLogoutConfirm">
              取消
            </button>
            <button type="button" class="btn btn-error btn-sm rounded-lg text-white" :disabled="logoutPending" @click="confirmLogout">
              <span v-if="logoutPending" class="loading loading-spinner loading-xs"></span>
              {{ logoutPending ? '退出中...' : '确认退出' }}
            </button>
          </div>
        </div>
        <button type="button" class="modal-backdrop" :disabled="logoutPending" @click="closeLogoutConfirm">关闭</button>
      </div>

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
            <div v-if="section.divider" class="my-2 border-t border-base-300/70"></div>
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

        <div class="relative shrink-0 px-2 py-2">
          <Transition name="profile-pop">
            <div
              v-if="profileMenuOpen"
              ref="desktopMenuRef"
              class="absolute bottom-[76px] z-50 rounded-xl border border-base-300/80 bg-base-100 p-2 shadow-lg"
              :class="sidebarCollapsed ? 'left-2 w-56' : 'left-2 right-2'"
            >
              <button
                type="button"
                class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content transition hover:bg-base-300/65"
                @click="openProfileCenter"
              >
                <Icon icon="solar:user-circle-linear" class="text-lg text-base-content/75" />
                <span>个人中心</span>
              </button>

              <button
                type="button"
                class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-base-content transition hover:bg-base-300/65"
                @click="openSettingsFromProfileMenu"
              >
                <Icon icon="solar:settings-linear" class="text-lg text-base-content/75" />
                <span>设置</span>
              </button>

              <button
                type="button"
                class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-error transition hover:bg-error/10"
                @click="requestLogout"
              >
                <Icon icon="solar:logout-2-linear" class="text-lg" />
                <span>退出登录</span>
              </button>

              <div class="my-2 border-t border-base-300/70 pt-2">
                <div class="flex items-center gap-2 rounded-xl bg-base-200/55 p-1.5">
                  <button
                    v-for="item in themeItems"
                    :key="item.value"
                    type="button"
                    class="theme-icon-btn"
                    :class="{ active: themeMode === item.value }"
                    :title="item.label"
                    :aria-label="item.label"
                    @click="setThemeMode(item.value)"
                  >
                    <Icon :icon="item.icon" />
                  </button>
                </div>
              </div>
            </div>
          </Transition>

          <button
            ref="desktopTriggerRef"
            type="button"
            class="relative flex w-full items-center rounded-xl border border-base-300/70 bg-base-100/70 px-2.5 py-2 text-left transition hover:border-primary/25 hover:bg-primary/5"
            :class="sidebarCollapsed ? 'justify-center' : 'gap-2.5'"
            :title="sidebarCollapsed ? userDisplayName : undefined"
            @click="toggleProfileMenu"
          >
            <span
              v-if="!sidebarCollapsed"
              class="user-tier-indicator"
              :class="userTier === 'PERMANENT_VIP' ? 'tier-permanent' : userTier === 'VIP' ? 'tier-vip' : 'tier-free'"
              :title="userTierLabel"
            >
              {{ userTierLabel }}
            </span>
            <div class="avatar">
              <div class="w-9 rounded-full">
                <img :src="userAvatar" alt="用户头像" />
              </div>
            </div>
            <div v-if="!sidebarCollapsed" class="min-w-0 flex-1">
              <p class="truncate text-sm font-bold text-base-content">{{ userDisplayName }}</p>
            </div>
          </button>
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

.app-version-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 10px 12px 0;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid #ffd8cc;
  background: linear-gradient(120deg, #fff3ee 0%, #ffe9df 100%);
  color: #9a4c37;
}

:global(:root[data-theme='dark'] .app-version-banner) {
  border-color: color-mix(in srgb, #ff7a59 50%, transparent);
  background: color-mix(in srgb, #ff7a59 16%, var(--color-base-200));
  color: #ffd4c8;
}

.profile-pop-enter-active,
.profile-pop-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.profile-pop-enter-from,
.profile-pop-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

.theme-icon-btn {
  position: relative;
  display: inline-grid;
  width: 34px;
  height: 34px;
  flex: 1 1 0;
  place-items: center;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.theme-icon-btn:hover {
  transform: translateY(-1px);
  background: color-mix(in srgb, var(--color-base-100) 76%, transparent);
  color: var(--color-base-content);
}

.theme-icon-btn.active {
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 12%, var(--color-base-100));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 20%, transparent);
}

.theme-icon-btn.active::after {
  content: '';
  position: absolute;
  right: 6px;
  top: 6px;
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--color-primary);
}

.theme-icon-btn svg {
  width: 18px;
  height: 18px;
}

.user-tier-indicator {
  position: absolute;
  top: -6px;
  right: -6px;
  min-height: 18px;
  padding: 0 8px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0;
  border: 1px solid transparent;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-base-100) 88%, transparent);
  pointer-events: none;
  z-index: 2;
}

.user-tier-indicator.tier-free {
  border-color: #d8e1ef;
  background: linear-gradient(145deg, #f7f9fd, #eff4fb);
  color: #5b6b84;
}

.user-tier-indicator.tier-vip {
  border-color: #f3d08c;
  background: linear-gradient(140deg, #fff7de, #ffe6b3);
  color: #8e5b10;
}

.user-tier-indicator.tier-permanent {
  border-color: #e8a74a;
  background: linear-gradient(140deg, #ffe8b0, #ffc86b);
  color: #6d3f05;
}

.user-tier-badge {
  display: inline-flex;
  align-items: center;
  height: 22px;
  border-radius: 999px;
  padding: 0 10px;
  font-size: 11px;
  line-height: 1;
  font-weight: 800;
  letter-spacing: 0;
  border: 1px solid #d8e1ef;
}

.tier-free {
  border: 1px solid #d8e1ef;
  background: linear-gradient(145deg, #f7f9fd, #eff4fb);
  color: #5b6b84;
}

.tier-vip {
  border: 1px solid #f3d08c;
  background: linear-gradient(140deg, #fff7de, #ffe6b3);
  color: #8e5b10;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

.tier-permanent {
  border: 1px solid #e8a74a;
  background: linear-gradient(140deg, #ffe8b0, #ffc86b);
  color: #6d3f05;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.78),
    0 4px 10px rgba(232, 167, 74, 0.28);
}

:global(:root[data-theme='dark'] .tier-free) {
  border-color: color-mix(in srgb, #7ea6e8 45%, transparent);
  background: color-mix(in srgb, #7ea6e8 18%, var(--color-base-200));
  color: #b9cff6;
}

:global(:root[data-theme='dark'] .tier-vip) {
  border-color: color-mix(in srgb, #ffcf71 55%, transparent);
  background: color-mix(in srgb, #ffcf71 20%, var(--color-base-200));
  color: #ffd98f;
}

:global(:root[data-theme='dark'] .tier-permanent) {
  border-color: color-mix(in srgb, #ffbe58 62%, transparent);
  background: color-mix(in srgb, #ffbe58 24%, var(--color-base-200));
  color: #ffd58a;
}
</style>
