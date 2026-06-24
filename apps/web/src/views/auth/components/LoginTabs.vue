<script setup lang="ts">
export type LoginTabMode = 'password-login' | 'code-login' | 'wechat-login';

defineProps<{
  modelValue: LoginTabMode;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: LoginTabMode];
}>();

const tabs: Array<{ key: LoginTabMode; label: string }> = [
  { key: 'password-login', label: '账号密码登录' },
  { key: 'code-login', label: '验证码登录' },
  // { key: 'wechat-login', label: '微信扫码登录' },
];
</script>

<template>
  <div class="login-tabs" role="tablist" aria-label="登录方式">
    <button
      v-for="tab in tabs"
      :key="tab.key"
      type="button"
      class="login-tab"
      :class="{ 'is-active': modelValue === tab.key }"
      role="tab"
      :aria-selected="modelValue === tab.key"
      @click="emit('update:modelValue', tab.key)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>

<style scoped>
.login-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-bottom: 1px solid #dbe3ef;
}

.login-tab {
  position: relative;
  display: inline-flex;
  height: 62px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  color: #8a98a9;
  font-size: 17px;
  font-weight: 600;
  line-height: 1;
  transition:
    color 160ms ease,
    background-color 160ms ease;
}

.login-tab::after {
  position: absolute;
  left: 18%;
  right: 18%;
  bottom: -1px;
  height: 4px;
  border-radius: 999px 999px 0 0;
  background: transparent;
  content: '';
  transition: background-color 160ms ease;
}

.login-tab:hover {
  color: #005bab;
}

.login-tab.is-active {
  color: #005bab;
  font-weight: 800;
}

.login-tab.is-active::after {
  background: #005bab;
}

@media (max-width: 1439px) {
  .login-tab {
    height: 56px;
    font-size: 15px;
  }
}

@media (max-width: 520px) {
  .login-tab {
    font-size: 13px;
  }
}
</style>
