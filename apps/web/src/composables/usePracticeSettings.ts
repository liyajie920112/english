import { ref } from 'vue';
import {
  readWebSettings,
  writeWebSettings,
  type PracticeAnswerDisplayStyle,
  type PracticePageTheme,
  type WebPracticeSettings,
} from './webSettingsStorage';

const practiceSettings = ref<WebPracticeSettings>({
  answerDisplayStyle: 'standard',
  theme: 'light',
  autoPlayCount: 1,
  correctReplayCount: 1,
  segmented: false,
});
let inited = false;

function initPracticeSettings() {
  if (inited || typeof window === 'undefined') return;
  inited = true;
  practiceSettings.value = { ...readWebSettings().practice };
}

function setPracticeSettings(patch: Partial<WebPracticeSettings>) {
  initPracticeSettings();
  practiceSettings.value = {
    ...practiceSettings.value,
    ...patch,
  };
  writeWebSettings({
    practice: practiceSettings.value,
  });
}

export function usePracticeSettings() {
  initPracticeSettings();
  return {
    practiceSettings,
    setPracticeSettings,
  };
}

export type { PracticeAnswerDisplayStyle, PracticePageTheme, WebPracticeSettings };

export { initPracticeSettings };
