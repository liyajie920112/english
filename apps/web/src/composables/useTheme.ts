import { computed, ref, watch } from 'vue';

export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'xiaoniao.web.theme-mode';
const themeMode = ref<ThemeMode>('system');
const systemPrefersDark = ref(false);
let inited = false;
let mediaQuery: MediaQueryList | null = null;

const resolvedTheme = computed<'light' | 'dark'>(() => {
  if (themeMode.value === 'system') {
    return systemPrefersDark.value ? 'dark' : 'light';
  }
  return themeMode.value;
});

function applyTheme() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme-mode', themeMode.value);
  root.setAttribute('data-theme', resolvedTheme.value);
}

function setThemeMode(next: ThemeMode) {
  themeMode.value = next;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, next);
  }
}

function initTheme() {
  if (inited || typeof window === 'undefined') return;
  inited = true;

  mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  systemPrefersDark.value = mediaQuery.matches;
  mediaQuery.addEventListener('change', (event) => {
    systemPrefersDark.value = event.matches;
  });

  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === 'light' || saved === 'dark' || saved === 'system') {
    themeMode.value = saved;
  }

  watch([themeMode, resolvedTheme], applyTheme, { immediate: true });
}

export function useTheme() {
  return {
    themeMode,
    resolvedTheme,
    setThemeMode,
  };
}

export { initTheme };
