import { computed, ref } from 'vue';
import {
  getCurrentUser,
  checkinVip,
  getCheckinPanel,
  loginByPhoneCode,
  loginByPhonePassword,
  logout,
  resetPasswordByCode,
  registerByPhone,
  verifyResetCode,
  updateCurrentUser,
} from '../api/auth';
type LoginLegalConsentPayload = { versionsByType: Record<string, string> };
import type { AppConfig, CheckinPanel, UserLegalStatus, UserProfile } from '../api/types';

export const AUTH_TOKEN_KEY = 'english_auth_token';

const token = ref<string | null>(typeof window !== 'undefined' ? window.localStorage.getItem(AUTH_TOKEN_KEY) : null);
const currentUser = ref<UserProfile | null>(null);
const DEFAULT_APP_CONFIG: AppConfig = {
  freeDailyQuotaSeconds: 1800,
  dailyQuotaEnabled: true,
};
const appConfig = ref<AppConfig>(DEFAULT_APP_CONFIG);
const legalStatus = ref<UserLegalStatus>({
  needsReconsent: false,
  required: { versionsByType: {} },
});
const authLoaded = ref(false);
let loadingPromise: Promise<void> | null = null;

function persistToken(nextToken: string | null) {
  token.value = nextToken;
  if (typeof window === 'undefined') return;

  if (nextToken) {
    window.localStorage.setItem(AUTH_TOKEN_KEY, nextToken);
  } else {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

export function clearAuth() {
  persistToken(null);
  currentUser.value = null;
  appConfig.value = DEFAULT_APP_CONFIG;
  legalStatus.value = { needsReconsent: false, required: { versionsByType: {} } };
  authLoaded.value = true;
}

async function loadCurrentUserInternal() {
  if (!token.value) {
    currentUser.value = null;
    authLoaded.value = true;
    return;
  }

  try {
    const payload = await getCurrentUser();
    currentUser.value = payload.user;
    appConfig.value = payload.appConfig || DEFAULT_APP_CONFIG;
    legalStatus.value = payload.legalStatus || { needsReconsent: false, required: { versionsByType: {} } };
  } catch {
    clearAuth();
    return;
  }

  authLoaded.value = true;
}

export function useAuth() {
  async function ensureAuthLoaded() {
    if (authLoaded.value) return;
    if (!loadingPromise) {
      loadingPromise = loadCurrentUserInternal().finally(() => {
        loadingPromise = null;
      });
    }
    await loadingPromise;
  }

  async function loginWithPassword(account: string, password: string, legalConsent?: LoginLegalConsentPayload) {
    const payload = await loginByPhonePassword({ account, password, legalConsent });
    persistToken(payload.token);
    currentUser.value = payload.user;
    appConfig.value = DEFAULT_APP_CONFIG;
    legalStatus.value = payload.legalStatus || { needsReconsent: false, required: { versionsByType: {} } };
    authLoaded.value = true;
    return payload.user;
  }

  async function loginWithCode(account: string, code: string, legalConsent?: LoginLegalConsentPayload) {
    const payload = await loginByPhoneCode({ account, code, legalConsent });
    persistToken(payload.token);
    currentUser.value = payload.user;
    appConfig.value = DEFAULT_APP_CONFIG;
    legalStatus.value = payload.legalStatus || { needsReconsent: false, required: { versionsByType: {} } };
    authLoaded.value = true;
    return payload.user;
  }

  async function registerWithPassword(input: {
    account: string;
    code: string;
    password: string;
    confirmPassword: string;
    legalConsent?: LoginLegalConsentPayload;
  }) {
    const payload = await registerByPhone(input);
    persistToken(payload.token);
    currentUser.value = payload.user;
    appConfig.value = DEFAULT_APP_CONFIG;
    legalStatus.value = payload.legalStatus || { needsReconsent: false, required: { versionsByType: {} } };
    authLoaded.value = true;
    return payload.user;
  }

  async function verifyResetCodeForAccount(account: string, code: string) {
    return verifyResetCode({ account, code });
  }

  async function resetPasswordForAccount(input: {
    account: string;
    resetToken: string;
    password: string;
    confirmPassword: string;
  }) {
    return resetPasswordByCode(input);
  }

  async function loadCurrentUserProfile() {
    await ensureAuthLoaded();
    return currentUser.value;
  }

  async function saveProfile(input: {
    name?: string;
    avatarUrl?: string;
    ignoreCase?: boolean;
    ignorePersonNames?: boolean;
    autoShowAnswerAfter?: number | null;
    autoAddReviewAfter?: number | null;
    ttsVoice?: 'us_female' | 'us_male' | 'us_child' | 'uk_female' | 'uk_male' | 'uk_child';
    settings?: {
      appearance?: {
        themeMode?: 'light' | 'dark' | 'system';
        fontFamily?: 'system' | 'anonymouspro';
      };
      pronunciation?: {
        ttsVoice?: 'us_female' | 'us_male' | 'us_child' | 'uk_female' | 'uk_male' | 'uk_child';
        ttsRate?: number;
        ttsVolume?: number;
      };
      practice?: {
        answerDisplayStyle?: 'compact' | 'standard' | 'detailed';
        theme?: 'light' | 'dark' | 'lightEyeCare' | 'darkEyeCare';
        autoPlayCount?: number;
        correctReplayCount?: number;
        segmented?: boolean;
        ignoreCase?: boolean;
        ignorePersonNames?: boolean;
        autoShowAnswerAfter?: number | null;
        autoAddReviewAfter?: number | null;
      };
    };
  }) {
    const user = await updateCurrentUser(input);
    currentUser.value = user;
    return user;
  }

  async function logoutUser() {
    try {
      if (token.value) {
        await logout();
      }
    } finally {
      clearAuth();
    }
  }

  async function checkinVipToday() {
    const result = await checkinVip();
    currentUser.value = result.user;
    authLoaded.value = true;
    return result;
  }

  async function loadCheckinPanel(year?: number, month?: number): Promise<CheckinPanel> {
    return getCheckinPanel(year, month);
  }

  return {
    token: computed(() => token.value),
    currentUser: computed(() => currentUser.value),
    appConfig: computed(() => appConfig.value),
    legalStatus: computed(() => legalStatus.value),
    isAuthenticated: computed(() => Boolean(token.value && currentUser.value)),
    authLoaded: computed(() => authLoaded.value),
    ensureAuthLoaded,
    loadCurrentUser: loadCurrentUserProfile,
    loginWithPassword,
    loginWithCode,
    registerWithPassword,
    verifyResetCodeForAccount,
    resetPasswordForAccount,
    saveProfile,
    checkinVipToday,
    loadCheckinPanel,
    logoutUser,
    clearAuth,
    setLegalStatus: (value: UserLegalStatus) => {
      legalStatus.value = value;
    },
  };
}
