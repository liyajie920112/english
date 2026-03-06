<script setup lang="ts">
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
  { key: 'home', label: '主页', route: '/' },
  { key: 'mine', label: '我的课程包' },
  { key: 'analysis', label: '成长分析' },
  { key: 'market', label: '课程包商城', route: '/' },
  { key: 'editor', label: '编辑端' },
  { key: 'settings', label: '设置', route: '/settings' },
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
