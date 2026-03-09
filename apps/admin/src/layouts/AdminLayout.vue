<script setup lang="ts">
import {
  Calendar,
  Document,
  FolderOpened,
  HomeFilled,
  User,
} from '@element-plus/icons-vue';
import { computed } from 'vue';
import { useRoute } from 'vue-router';

const route = useRoute();
const title = computed(() => (route.meta.title as string) || '管理后台');
const breadcrumbs = computed(() => ['管理后台', title.value]);
const logoSrc = '/logo/xiaoniao-logo.png';

function onLogoError(event: Event) {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.src.endsWith('/logo/xiaoniao-logo.png')) return;
  img.src = '/logo/xiaoniao-logo.png';
}
</script>

<template>
  <div class="admin-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-logo-wrap">
          <div class="brand-logo">
            <img :src="logoSrc" alt="小鸟英语 Logo" @error="onLogoError" />
          </div>
          <div class="brand-text">
            <strong>小鸟英语</strong>
            <span>管理后台</span>
          </div>
        </div>
      </div>

      <el-menu
        :default-active="route.path"
        class="menu"
        router
        background-color="transparent"
        text-color="#d4d8e8"
        active-text-color="#ffffff"
      >
        <el-menu-item index="/dashboard">
          <el-icon><HomeFilled /></el-icon>
          <span>仪表盘</span>
        </el-menu-item>
        <el-menu-item index="/users">
          <el-icon><User /></el-icon>
          <span>用户管理</span>
        </el-menu-item>
        <el-menu-item index="/courses">
          <el-icon><Document /></el-icon>
          <span>课程管理</span>
        </el-menu-item>
        <el-menu-item index="/course-categories">
          <el-icon><FolderOpened /></el-icon>
          <span>分类管理</span>
        </el-menu-item>
        <el-menu-item index="/chapters">
          <el-icon><Calendar /></el-icon>
          <span>章节管理</span>
        </el-menu-item>
        <el-menu-item index="/sentences">
          <el-icon><Document /></el-icon>
          <span>句子管理</span>
        </el-menu-item>
      </el-menu>
    </aside>

    <section class="content-wrap">
      <header class="topbar">
        <el-breadcrumb separator="/">
          <el-breadcrumb-item v-for="item in breadcrumbs" :key="item">
            {{ item }}
          </el-breadcrumb-item>
        </el-breadcrumb>
      </header>
      <main class="content-panel">
        <router-view />
      </main>
    </section>
  </div>
</template>
