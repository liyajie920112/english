<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed } from 'vue';
import { useMessage } from 'naive-ui';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const route = useRoute();
const router = useRouter();
const message = useMessage();
const auth = useAuthStore();

const navItems = [
  { to: '/dashboard', label: '仪表盘', icon: 'lucide:layout-dashboard' },
  { to: '/courses', label: '课程管理', icon: 'lucide:book-open' },
  { to: '/course-import', label: '课程导入', icon: 'lucide:database-backup' },
  { to: '/daily-quotes', label: '每日金句', icon: 'lucide:sparkles' },
  { to: '/legal-documents', label: '协议管理', icon: 'lucide:scroll-text' },
  { to: '/review-book', label: '复习池管理', icon: 'lucide:notebook-tabs' },
  { to: '/categories', label: '分类管理', icon: 'lucide:folder-tree' },
  { to: '/users', label: '用户管理', icon: 'lucide:users' },
  { to: '/studio', label: '课程一体化', icon: 'lucide:blocks' },
];

const title = computed(() => String(route.meta.title || '管理后台'));
const isWide = computed(() => Boolean(route.meta.wide));
const hideTopTitle = computed(() => Boolean(route.meta.hideTopTitle));
const activePath = computed(() => (route.path.startsWith('/studio') ? '/studio' : route.path));
const breadcrumbs = computed(() => ['小鸟英语后台', title.value]);

async function logout() {
  await auth.logout();
  message.success('已退出登录');
  await router.replace({ name: 'login' });
}
</script>

<template>
  <div class="admin-layout">
    <aside class="admin-sidebar">
      <RouterLink class="brand" to="/dashboard">
        <img class="brand-mark" src="/logo/logo_new_94.png" alt="小鸟英语" />
        <div>
          <strong>小鸟英语</strong>
          <span>Admin Next</span>
        </div>
      </RouterLink>

      <nav class="nav-list" aria-label="后台导航">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          class="nav-item"
          :class="{ 'nav-item--active': activePath === item.to }"
          :to="item.to"
        >
          <Icon :icon="item.icon" width="18" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>

      <div class="sidebar-footer">
        <div class="user-chip">
          <span class="avatar">{{ (auth.currentUser?.name || '管').slice(0, 1) }}</span>
          <div>
            <strong>{{ auth.currentUser?.name || '管理员' }}</strong>
            <span>{{ auth.currentUser?.phone || auth.currentUser?.email || '已登录' }}</span>
          </div>
        </div>
        <button class="logout-btn" type="button" @click="logout">
          <Icon icon="lucide:log-out" width="16" />
          退出
        </button>
      </div>
    </aside>

    <section class="admin-main">
      <header class="admin-topbar">
        <div>
          <div class="breadcrumbs">
            <span v-for="(crumb, index) in breadcrumbs" :key="crumb">
              {{ crumb }}<b v-if="index < breadcrumbs.length - 1">/</b>
            </span>
          </div>
          <h1 v-if="!hideTopTitle">{{ title }}</h1>
        </div>
      </header>

      <main class="admin-content" :class="{ 'admin-content--wide': isWide }">
        <RouterView />
      </main>
    </section>
  </div>
</template>

<style scoped>
.admin-layout {
  display: grid;
  grid-template-columns: 212px minmax(0, 1fr);
  height: 100vh;
  background: var(--admin-bg);
}

.admin-sidebar {
  display: flex;
  min-height: 0;
  flex-direction: column;
  border-right: 1px solid var(--admin-border);
  background: #fff;
  padding: 18px 14px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 4px 22px;
}

.brand-mark {
  width: 38px;
  height: 38px;
  object-fit: contain;
}

.brand strong,
.user-chip strong {
  display: block;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.2;
}

.brand span,
.user-chip span {
  color: var(--admin-muted);
  font-size: 12px;
}

.nav-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: 8px;
  color: var(--admin-muted);
  font-size: 14px;
  font-weight: 600;
  padding: 10px 11px;
  transition: background 160ms ease, color 160ms ease;
}

.nav-item:hover,
.nav-item--active {
  background: #f2f9ff;
  color: var(--admin-blue);
}

.sidebar-footer {
  display: grid;
  gap: 10px;
  border-top: 1px solid var(--admin-border);
  padding-top: 14px;
}

.user-chip {
  display: flex;
  align-items: center;
  gap: 10px;
}

.avatar {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 50%;
  background: var(--admin-bg);
  color: var(--admin-blue);
  font-weight: 700;
}

.logout-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 0;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.05);
  color: var(--admin-muted);
  font-weight: 600;
  padding: 8px;
}

.admin-main {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}

.admin-topbar {
  flex-shrink: 0;
  padding: 22px 32px 14px;
}

.breadcrumbs {
  display: flex;
  gap: 8px;
  color: var(--admin-muted);
  font-size: 13px;
}

.breadcrumbs b {
  margin-left: 8px;
  color: var(--admin-subtle);
  font-weight: 400;
}

.admin-topbar h1 {
  margin: 8px 0 0;
  color: var(--admin-text);
  font-size: 26px;
  line-height: 1.2;
  letter-spacing: -0.625px;
}

.admin-content {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 0 32px 32px;
}

.admin-content > :deep(*) {
  max-width: 1280px;
  margin-right: auto;
}

.admin-content--wide > :deep(*) {
  max-width: none;
}

@media (max-width: 900px) {
  .admin-layout {
    grid-template-columns: 1fr;
  }

  .admin-sidebar {
    display: none;
  }

  .admin-topbar,
  .admin-content {
    padding-left: 16px;
    padding-right: 16px;
  }
}
</style>
