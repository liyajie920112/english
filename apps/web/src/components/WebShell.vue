<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useTheme, type ThemeMode } from '../composables/useTheme';

const props = withDefaults(
  defineProps<{
    activeMenu?: 'market' | 'mine' | 'analysis' | 'archive' | 'arena';
  }>(),
  {
    activeMenu: 'market',
  },
);

const router = useRouter();
const logoSrc = '/logo/xiaoniao-logo.png';
const { themeMode, setThemeMode } = useTheme();

function onLogoError(event: Event) {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.src.endsWith('/logo/xiaoniao-logo.svg')) return;
  img.src = '/logo/xiaoniao-logo.svg';
}

const themeOptions: Array<{ label: string; value: ThemeMode }> = [
  { label: '明亮', value: 'light' },
  { label: '暗黑', value: 'dark' },
  { label: '跟随系统', value: 'system' },
];

function onThemeChange(mode: ThemeMode) {
  setThemeMode(mode);
}

const menuItems = computed(() => [
  { key: 'home', label: '主页', route: '/' },
  { key: 'mine', label: '我的课程包' },
  { key: 'analysis', label: '成长分析' },
  { key: 'market', label: '课程包商城', route: '/' },
  { key: 'editor', label: '编辑端' },
]);

function onMenuClick(item: { key: string; route?: string }) {
  if (item.route) {
    router.push(item.route);
  }
}
</script>

<template>
  <main class="web-shell">
    <aside class="shell-sidebar">
      <div class="brand">
        <div class="brand-logo">
          <img :src="logoSrc" alt="小鸟英语 Logo" @error="onLogoError" />
        </div>
        <strong>小鸟英语</strong>
      </div>

      <nav class="menu-list">
        <button
          v-for="item in menuItems"
          :key="item.key"
          type="button"
          class="menu-item"
          :class="{ active: activeMenu === item.key }"
          @click="onMenuClick(item)"
        >
          {{ item.label }}
        </button>
      </nav>

      <section class="theme-box">
        <p>主题模式</p>
        <div class="theme-options">
          <button
            v-for="item in themeOptions"
            :key="item.value"
            type="button"
            :class="['theme-btn', { active: themeMode === item.value }]"
            @click="onThemeChange(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </section>
    </aside>

    <section class="shell-content">
      <slot />
    </section>
  </main>
</template>

<style scoped>
.web-shell {
  min-height: 100vh;
  display: grid;
  grid-template-columns: 250px minmax(0, 1fr);
  background: var(--shell-bg);
}

.shell-sidebar {
  border-right: 1px solid var(--border);
  background: var(--shell-sidebar-bg);
  padding: 18px 14px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 22px;
}

.brand-logo {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-1);
  border: 1px solid var(--border);
  overflow: hidden;
}

.brand-logo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.brand strong {
  font-size: 22px;
  color: var(--text);
}

.menu-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.menu-item {
  border: 0;
  background: transparent;
  text-align: left;
  border-radius: 10px;
  padding: 11px 12px;
  color: var(--text-soft);
  cursor: pointer;
}

.menu-item.active {
  background: var(--menu-active-bg);
  color: var(--text);
  font-weight: 600;
}

.shell-content {
  padding: 16px;
}

.theme-box {
  margin-top: 18px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-1);
}

.theme-box p {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 12px;
}

.theme-options {
  display: grid;
  gap: 7px;
}

.theme-btn {
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-soft);
  border-radius: 9px;
  padding: 7px 9px;
  text-align: left;
  cursor: pointer;
}

.theme-btn.active {
  border-color: var(--accent);
  color: var(--text);
  background: color-mix(in srgb, var(--accent) 14%, var(--surface-2));
}

@media (max-width: 980px) {
  .web-shell {
    grid-template-columns: 1fr;
  }

  .shell-sidebar {
    border-right: 0;
    border-bottom: 1px solid #e5e7eb;
  }
}
</style>
