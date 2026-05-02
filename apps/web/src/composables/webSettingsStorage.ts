export type ThemeMode = 'light' | 'dark' | 'system';
export type AppFontFamily = 'system' | 'anonymouspro';
export type TtsVoiceCode = 'us_female' | 'us_male' | 'us_child' | 'uk_female' | 'uk_male' | 'uk_child';
export type PracticeAnswerDisplayStyle = 'compact' | 'standard' | 'detailed';
export type PracticePageTheme = 'light' | 'dark' | 'lightEyeCare' | 'darkEyeCare';

export interface WebAppearanceSettings {
  themeMode: ThemeMode;
  fontFamily: AppFontFamily;
}

export interface WebPronunciationSettings {
  ttsVoice: TtsVoiceCode;
  ttsRate: number;
  ttsVolume: number;
}

export interface WebPracticeSettings {
  answerDisplayStyle: PracticeAnswerDisplayStyle;
  theme: PracticePageTheme;
  autoPlayCount: number;
  correctReplayCount: number;
  segmented: boolean;
}

export interface WebSettings {
  appearance: WebAppearanceSettings;
  pronunciation: WebPronunciationSettings;
  practice: WebPracticeSettings;
}

type WebSettingsPatch = {
  appearance?: Partial<WebAppearanceSettings>;
  pronunciation?: Partial<WebPronunciationSettings>;
  practice?: Partial<WebPracticeSettings>;
};

const STORAGE_KEY = 'xiaoniao.web.settings';
const LEGACY_THEME_KEY = 'xiaoniao.web.theme-mode';
const LEGACY_FONT_KEY = 'xiaoniao.web.font-family';

const DEFAULT_SETTINGS: WebSettings = {
  appearance: {
    themeMode: 'system',
    fontFamily: 'system',
  },
  pronunciation: {
    ttsVoice: 'us_female',
    ttsRate: 1,
    ttsVolume: 100,
  },
  practice: {
    answerDisplayStyle: 'standard',
    theme: 'light',
    autoPlayCount: 1,
    correctReplayCount: 1,
    segmented: false,
  },
};

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

function isFontFamily(value: unknown): value is AppFontFamily {
  return value === 'system' || value === 'anonymouspro';
}

function isTtsVoiceCode(value: unknown): value is TtsVoiceCode {
  return (
    value === 'us_female' ||
    value === 'us_male' ||
    value === 'us_child' ||
    value === 'uk_female' ||
    value === 'uk_male' ||
    value === 'uk_child'
  );
}

function isPracticeAnswerDisplayStyle(value: unknown): value is PracticeAnswerDisplayStyle {
  return value === 'compact' || value === 'standard' || value === 'detailed';
}

function isPracticePageTheme(value: unknown): value is PracticePageTheme {
  return value === 'light' || value === 'dark' || value === 'lightEyeCare' || value === 'darkEyeCare';
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function normalizeSettings(input: unknown): WebSettings {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  const record = input as Record<string, unknown>;
  const appearanceInput = (record.appearance || {}) as Record<string, unknown>;
  const pronunciationInput = (record.pronunciation || {}) as Record<string, unknown>;
  const practiceInput = (record.practice || {}) as Record<string, unknown>;

  const themeMode = isThemeMode(appearanceInput.themeMode) ? appearanceInput.themeMode : DEFAULT_SETTINGS.appearance.themeMode;
  const fontFamily = isFontFamily(appearanceInput.fontFamily) ? appearanceInput.fontFamily : DEFAULT_SETTINGS.appearance.fontFamily;
  const ttsVoice = isTtsVoiceCode(pronunciationInput.ttsVoice) ? pronunciationInput.ttsVoice : DEFAULT_SETTINGS.pronunciation.ttsVoice;

  const rawRate = Number(pronunciationInput.ttsRate);
  const ttsRate = Number.isFinite(rawRate) ? clamp(rawRate, 0.5, 2) : DEFAULT_SETTINGS.pronunciation.ttsRate;

  const rawVolume = Number(pronunciationInput.ttsVolume);
  const ttsVolume = Number.isFinite(rawVolume) ? clamp(Math.round(rawVolume), 0, 100) : DEFAULT_SETTINGS.pronunciation.ttsVolume;
  const rawAutoPlayCount = Number(practiceInput.autoPlayCount);
  const autoPlayCount = Number.isFinite(rawAutoPlayCount) ? clamp(Math.round(rawAutoPlayCount), 0, 3) : DEFAULT_SETTINGS.practice.autoPlayCount;
  const rawCorrectReplayCount = Number(practiceInput.correctReplayCount);
  const correctReplayCount = Number.isFinite(rawCorrectReplayCount)
    ? clamp(Math.round(rawCorrectReplayCount), 0, 3)
    : DEFAULT_SETTINGS.practice.correctReplayCount;
  const answerDisplayStyle = isPracticeAnswerDisplayStyle(practiceInput.answerDisplayStyle)
    ? practiceInput.answerDisplayStyle
    : DEFAULT_SETTINGS.practice.answerDisplayStyle;
  const theme = isPracticePageTheme(practiceInput.theme) ? practiceInput.theme : DEFAULT_SETTINGS.practice.theme;
  const segmented = typeof practiceInput.segmented === 'boolean' ? practiceInput.segmented : DEFAULT_SETTINGS.practice.segmented;

  return {
    appearance: { themeMode, fontFamily },
    pronunciation: { ttsVoice, ttsRate, ttsVolume },
    practice: { answerDisplayStyle, theme, autoPlayCount, correctReplayCount, segmented },
  };
}

function readLegacyAppearanceFallback() {
  if (typeof window === 'undefined') return null;
  const savedTheme = window.localStorage.getItem(LEGACY_THEME_KEY);
  const savedFont = window.localStorage.getItem(LEGACY_FONT_KEY);
  if (!savedTheme && !savedFont) return null;

  return {
    themeMode: isThemeMode(savedTheme) ? savedTheme : DEFAULT_SETTINGS.appearance.themeMode,
    fontFamily: isFontFamily(savedFont) ? savedFont : DEFAULT_SETTINGS.appearance.fontFamily,
  } satisfies WebAppearanceSettings;
}

export function readWebSettings(): WebSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_SETTINGS };
  }

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      return normalizeSettings(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  const legacyAppearance = readLegacyAppearanceFallback();
  if (legacyAppearance) {
    const migrated = {
      ...DEFAULT_SETTINGS,
      appearance: legacyAppearance,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
    return migrated;
  }

  return { ...DEFAULT_SETTINGS };
}

export function writeWebSettings(patch: WebSettingsPatch) {
  if (typeof window === 'undefined') return;
  const current = readWebSettings();
  const next = normalizeSettings({
    ...current,
    ...patch,
    appearance: {
      ...current.appearance,
      ...(patch.appearance || {}),
    },
    pronunciation: {
      ...current.pronunciation,
      ...(patch.pronunciation || {}),
    },
    practice: {
      ...current.practice,
      ...(patch.practice || {}),
    },
  });
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function getDefaultWebSettings() {
  return { ...DEFAULT_SETTINGS };
}
