import { ref, watch } from 'vue';
import { readWebSettings, writeWebSettings, type AppFontFamily } from './webSettingsStorage';
export type { AppFontFamily } from './webSettingsStorage';

const fontFamily = ref<AppFontFamily>('system');
let inited = false;

const fontStacks: Record<AppFontFamily, string> = {
  system: '"Songti SC", "STSong", "Noto Serif CJK SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif',
  anonymouspro: '"Anonymous Pro", "Songti SC", "STSong", "Noto Serif CJK SC", "Microsoft YaHei", monospace',
};

function applyFont() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--app-font-sans', fontStacks[fontFamily.value]);
  root.setAttribute('data-font-family', fontFamily.value);
}

function setFontFamily(next: AppFontFamily) {
  fontFamily.value = next;
  writeWebSettings({
    appearance: {
      fontFamily: next,
    },
  });
}

function initFontPreference() {
  if (inited || typeof window === 'undefined') return;
  inited = true;

  fontFamily.value = readWebSettings().appearance.fontFamily;

  watch(fontFamily, applyFont, { immediate: true });
}

export function useFontPreference() {
  return {
    fontFamily,
    setFontFamily,
  };
}

export { initFontPreference };
