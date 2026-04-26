<script setup lang="ts">
import { NConfigProvider, NDialogProvider, NMessageProvider, zhCN, dateZhCN } from 'naive-ui';
import type { GlobalThemeOverrides } from 'naive-ui';

const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#0075de',
    primaryColorHover: '#097fe8',
    primaryColorPressed: '#005bab',
    primaryColorSuppl: '#097fe8',
    borderRadius: '4px',
    borderColor: 'rgba(0,0,0,0.1)',
    textColorBase: 'rgba(0,0,0,0.95)',
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  Button: {
    borderRadiusMedium: '4px',
    fontWeight: '600',
  },
  Card: {
    borderRadius: '12px',
  },
  Input: {
    borderRadius: '4px',
  },
};
</script>

<template>
  <NConfigProvider :locale="zhCN" :date-locale="dateZhCN" :theme-overrides="themeOverrides">
    <NDialogProvider>
      <NMessageProvider>
        <RouterView />
      </NMessageProvider>
    </NDialogProvider>
  </NConfigProvider>
</template>
