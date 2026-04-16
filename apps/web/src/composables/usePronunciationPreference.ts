import { ref } from 'vue';
import { readWebSettings, writeWebSettings, type TtsVoiceCode } from './webSettingsStorage';

export type PronunciationPreference = {
  ttsVoice: TtsVoiceCode;
  ttsRate: number;
  ttsVolume: number;
};

const pronunciation = ref<PronunciationPreference>({
  ttsVoice: 'us_female',
  ttsRate: 1,
  ttsVolume: 100,
});
let inited = false;

function initPronunciationPreference() {
  if (inited || typeof window === 'undefined') return;
  inited = true;
  pronunciation.value = { ...readWebSettings().pronunciation };
}

function setPronunciationPreference(patch: Partial<PronunciationPreference>) {
  initPronunciationPreference();
  pronunciation.value = {
    ...pronunciation.value,
    ...patch,
  };
  writeWebSettings({
    pronunciation: pronunciation.value,
  });
}

export function usePronunciationPreference() {
  initPronunciationPreference();
  return {
    pronunciation,
    setPronunciationPreference,
  };
}

export { initPronunciationPreference };

