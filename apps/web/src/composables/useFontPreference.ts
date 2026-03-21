import { ref, watch } from 'vue';

export type AppFontFamily = 'system' | 'anonymouspro';

const STORAGE_KEY = 'xiaoniao.web.font-family';
const fontFamily = ref<AppFontFamily>('system');
let inited = false;

const fontStacks: Record<AppFontFamily, string> = {
  system: '"PingFang SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif',
  anonymouspro: '"Anonymous Pro", "PingFang SC", "Microsoft YaHei", monospace',
};

function applyFont() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--app-font-sans', fontStacks[fontFamily.value]);
  root.setAttribute('data-font-family', fontFamily.value);
}

function setFontFamily(next: AppFontFamily) {
  fontFamily.value = next;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, next);
  }
}

function initFontPreference() {
  if (inited || typeof window === 'undefined') return;
  inited = true;

  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === 'system' || saved === 'anonymouspro') {
    fontFamily.value = saved;
  }

  watch(fontFamily, applyFont, { immediate: true });
}

export function useFontPreference() {
  return {
    fontFamily,
    setFontFamily,
  };
}

export { initFontPreference };
