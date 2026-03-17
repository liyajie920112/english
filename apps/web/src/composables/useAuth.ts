import { computed, ref } from 'vue';
import { getCurrentUser, login, logout, register, updateCurrentUser } from '../api/auth';
import type { UserProfile } from '../api/types';

export const AUTH_TOKEN_KEY = 'english_auth_token';

const token = ref<string | null>(typeof window !== 'undefined' ? window.localStorage.getItem(AUTH_TOKEN_KEY) : null);
const currentUser = ref<UserProfile | null>(null);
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
  authLoaded.value = true;
}

async function loadCurrentUserInternal() {
  if (!token.value) {
    currentUser.value = null;
    authLoaded.value = true;
    return;
  }

  try {
    currentUser.value = await getCurrentUser();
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

  async function loginWithPassword(email: string, password: string) {
    const payload = await login({ email, password });
    persistToken(payload.token);
    currentUser.value = payload.user;
    authLoaded.value = true;
    return payload.user;
  }

  async function registerWithPassword(input: {
    name: string;
    email: string;
    password: string;
    avatarUrl?: string;
  }) {
    const payload = await register(input);
    persistToken(payload.token);
    currentUser.value = payload.user;
    authLoaded.value = true;
    return payload.user;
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
    practiceDifficulty?: 'beginner' | 'intermediate' | 'advanced';
    ttsVoice?: string;
    ttsRate?: number;
    ttsVolume?: number;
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

  return {
    token: computed(() => token.value),
    currentUser: computed(() => currentUser.value),
    isAuthenticated: computed(() => Boolean(token.value && currentUser.value)),
    authLoaded: computed(() => authLoaded.value),
    ensureAuthLoaded,
    loadCurrentUser: loadCurrentUserProfile,
    loginWithPassword,
    registerWithPassword,
    saveProfile,
    logoutUser,
    clearAuth,
  };
}
