import { computed, ref, watch } from 'vue';
import { readWebSettings, writeWebSettings, type ThemeMode } from './webSettingsStorage';
export type { ThemeMode } from './webSettingsStorage';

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
  writeWebSettings({
    appearance: {
      themeMode: next,
    },
  });
}

function initTheme() {
  if (inited || typeof window === 'undefined') return;
  inited = true;

  mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  systemPrefersDark.value = mediaQuery.matches;
  mediaQuery.addEventListener('change', (event) => {
    systemPrefersDark.value = event.matches;
  });

  themeMode.value = readWebSettings().appearance.themeMode;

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
