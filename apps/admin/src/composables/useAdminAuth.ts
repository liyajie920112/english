import { computed, ref } from 'vue';
import { adminLogin, adminLogout, getAdminCurrentUser } from '../api/auth';
import type { AdminUser } from '../api/types';

export const ADMIN_AUTH_TOKEN_KEY = 'english_admin_token';

const token = ref<string | null>(typeof window !== 'undefined' ? window.localStorage.getItem(ADMIN_AUTH_TOKEN_KEY) : null);
const currentUser = ref<AdminUser | null>(null);
const authLoaded = ref(false);
let loadingPromise: Promise<void> | null = null;

function persistToken(nextToken: string | null) {
  token.value = nextToken;
  if (typeof window === 'undefined') return;

  if (nextToken) {
    window.localStorage.setItem(ADMIN_AUTH_TOKEN_KEY, nextToken);
  } else {
    window.localStorage.removeItem(ADMIN_AUTH_TOKEN_KEY);
  }
}

export function clearAdminAuth() {
  persistToken(null);
  currentUser.value = null;
  authLoaded.value = true;
}

async function loadCurrentAdminInternal() {
  if (!token.value) {
    currentUser.value = null;
    authLoaded.value = true;
    return;
  }

  try {
    currentUser.value = await getAdminCurrentUser();
  } catch {
    clearAdminAuth();
    return;
  }

  authLoaded.value = true;
}

export function useAdminAuth() {
  async function ensureAuthLoaded() {
    if (authLoaded.value) return;
    if (!loadingPromise) {
      loadingPromise = loadCurrentAdminInternal().finally(() => {
        loadingPromise = null;
      });
    }
    await loadingPromise;
  }

  async function loginWithPassword(email: string, password: string) {
    const payload = await adminLogin({ email, password });
    persistToken(payload.token);
    currentUser.value = payload.user;
    authLoaded.value = true;
    return payload.user;
  }

  async function logoutUser() {
    try {
      if (token.value) {
        await adminLogout();
      }
    } finally {
      clearAdminAuth();
    }
  }

  return {
    token: computed(() => token.value),
    currentUser: computed(() => currentUser.value),
    isAuthenticated: computed(() => Boolean(token.value && currentUser.value)),
    authLoaded: computed(() => authLoaded.value),
    ensureAuthLoaded,
    loginWithPassword,
    logoutUser,
    clearAuth: clearAdminAuth,
  };
}
