import { computed, type ComputedRef } from 'vue';
import type { PracticePageTheme } from './usePracticeSettings';

function resolveRootThemeForPractice(theme: PracticePageTheme): 'light' | 'dark' {
  return theme === 'dark' || theme === 'darkEyeCare' ? 'dark' : 'light';
}

export function usePracticeThemeScope(practicePageTheme: ComputedRef<PracticePageTheme>) {
  const practiceThemeClass = computed(() => {
    const classMap: Record<PracticePageTheme, string> = {
      light: 'practice-theme-light',
      dark: 'practice-theme-dark',
      lightEyeCare: 'practice-theme-light-eye',
      darkEyeCare: 'practice-theme-dark-eye',
    };
    return classMap[practicePageTheme.value];
  });

  const snapshot = {
    theme: '',
    mode: '',
  };

  function captureSnapshot() {
    if (typeof document === 'undefined') return;
    snapshot.theme = document.documentElement.getAttribute('data-theme') || '';
    snapshot.mode = document.documentElement.getAttribute('data-theme-mode') || '';
  }

  function applyScopedRootTheme() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const resolved = resolveRootThemeForPractice(practicePageTheme.value);
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-theme-mode', resolved);
  }

  function restoreRootTheme() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (snapshot.theme) root.setAttribute('data-theme', snapshot.theme);
    else root.removeAttribute('data-theme');
    if (snapshot.mode) root.setAttribute('data-theme-mode', snapshot.mode);
    else root.removeAttribute('data-theme-mode');
  }

  return {
    practiceThemeClass,
    captureSnapshot,
    applyScopedRootTheme,
    restoreRootTheme,
  };
}
