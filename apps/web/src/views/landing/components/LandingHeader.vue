<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { shallowRef } from 'vue';

const emit = defineEmits<{
  navigate: [id: string];
  login: [];
  trial: [];
}>();

const mobileOpen = shallowRef(false);
const navItems = [
  { id: 'dictation', label: '体验听写' },
  { id: 'method', label: '学习方式' },
  { id: 'courses', label: '课程' },
];

function navigate(id: string) {
  mobileOpen.value = false;
  emit('navigate', id);
}
</script>

<template>
  <header class="landing-header">
    <div class="landing-header__inner">
      <button type="button" class="landing-header__brand" aria-label="回到首页" @click="navigate('top')">
        <img src="/logo/xiaoniao-logo.png" alt="" />
        <img class="landing-header__wordmark" src="/logo/xiaoniao-text-black.png" alt="小鸟英语" />
      </button>

      <nav class="landing-header__nav" aria-label="首页导航">
        <button v-for="item in navItems" :key="item.id" type="button" @click="navigate(item.id)">
          {{ item.label }}
        </button>
      </nav>

      <div class="landing-header__actions">
        <button type="button" class="landing-header__login" @click="emit('login')">登录</button>
        <button type="button" class="landing-header__trial" @click="emit('trial')">免费体验</button>
        <button
          type="button"
          class="landing-header__menu"
          :aria-expanded="mobileOpen"
          aria-label="打开导航菜单"
          @click="mobileOpen = !mobileOpen"
        >
          <Icon :icon="mobileOpen ? 'solar:close-circle-linear' : 'solar:hamburger-menu-linear'" />
        </button>
      </div>
    </div>

    <nav v-if="mobileOpen" class="landing-header__mobile" aria-label="移动端首页导航">
      <button v-for="item in navItems" :key="item.id" type="button" @click="navigate(item.id)">
        {{ item.label }}
      </button>
      <button type="button" class="landing-header__mobile-primary" @click="emit('trial')">免费体验</button>
    </nav>
  </header>
</template>

<style scoped>
.landing-header {
  position: fixed;
  inset: 0 0 auto;
  z-index: 40;
  border-bottom: 1px solid rgba(204, 220, 240, 0.72);
  background: rgba(248, 251, 255, 0.9);
  backdrop-filter: blur(18px);
}

.landing-header__inner {
  display: flex;
  width: min(1180px, calc(100% - 64px));
  height: 68px;
  margin: 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 28px;
}

.landing-header__brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  border: 0;
  background: transparent;
  padding: 0;
}

.landing-header__brand img:first-child {
  width: 36px;
  height: 36px;
  object-fit: contain;
}

.landing-header__wordmark {
  width: 92px;
  height: auto;
  object-fit: contain;
}

.landing-header__nav {
  display: flex;
  flex: 1;
  justify-content: center;
  gap: clamp(24px, 4vw, 48px);
}

.landing-header__nav button,
.landing-header__mobile button {
  border: 0;
  background: transparent;
  color: #53647e;
  font-size: 14px;
  font-weight: 750;
  transition: color 160ms ease;
}

.landing-header__nav button:hover {
  color: #126fe4;
}

.landing-header__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.landing-header__login,
.landing-header__trial,
.landing-header__mobile-primary {
  height: 38px;
  border-radius: 10px;
  padding: 0 17px;
  font-size: 14px;
  font-weight: 800;
}

.landing-header__login {
  border: 1px solid #cbd9ec;
  background: transparent;
  color: #23456f;
}

.landing-header__trial,
.landing-header__mobile-primary {
  border: 1px solid #126fe4;
  background: #126fe4;
  color: #fff;
  box-shadow: 0 8px 20px rgba(18, 111, 228, 0.18);
}

.landing-header__menu {
  display: none;
  width: 40px;
  height: 40px;
  place-items: center;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #23456f;
  font-size: 23px;
}

.landing-header__mobile {
  display: none;
}

@media (max-width: 760px) {
  .landing-header__inner {
    width: min(100% - 28px, 560px);
  }

  .landing-header__nav,
  .landing-header__actions > .landing-header__login,
  .landing-header__actions > .landing-header__trial {
    display: none;
  }

  .landing-header__menu {
    display: grid;
  }

  .landing-header__mobile {
    display: grid;
    gap: 4px;
    border-top: 1px solid #dce7f5;
    padding: 10px 14px 16px;
    background: #f8fbff;
  }

  .landing-header__mobile button {
    min-height: 42px;
  }

  .landing-header__mobile-primary {
    margin-top: 4px;
    background: #126fe4 !important;
    color: #fff !important;
  }
}
</style>
