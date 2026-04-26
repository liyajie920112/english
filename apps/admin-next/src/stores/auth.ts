import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { adminLogin, adminLogout, getAdminCurrentUser } from '@/api/auth';
import type { AdminUser } from '@/api/types';
import { readAdminToken, writeAdminToken } from './authSession';

export const useAuthStore = defineStore('admin-next-auth', () => {
  const token = ref<string | null>(readAdminToken());
  const currentUser = ref<AdminUser | null>(null);
  const loaded = ref(false);
  let loadingPromise: Promise<void> | null = null;

  function persistToken(nextToken: string | null) {
    token.value = nextToken;
    writeAdminToken(nextToken);
  }

  function clearAuth() {
    persistToken(null);
    currentUser.value = null;
    loaded.value = true;
  }

  async function ensureLoaded() {
    if (loaded.value) return;
    if (!token.value) {
      clearAuth();
      return;
    }
    if (!loadingPromise) {
      loadingPromise = getAdminCurrentUser()
        .then((user) => {
          currentUser.value = user;
          loaded.value = true;
        })
        .catch(() => clearAuth())
        .finally(() => {
          loadingPromise = null;
        });
    }
    await loadingPromise;
  }

  async function login(account: string, password: string) {
    const payload = await adminLogin({ phone: account, password });
    persistToken(payload.token);
    currentUser.value = payload.user;
    loaded.value = true;
  }

  async function logout() {
    try {
      if (token.value) await adminLogout();
    } finally {
      clearAuth();
    }
  }

  return {
    token: computed(() => token.value),
    currentUser: computed(() => currentUser.value),
    isAuthenticated: computed(() => Boolean(token.value && currentUser.value)),
    loaded: computed(() => loaded.value),
    ensureLoaded,
    login,
    logout,
    clearAuth,
  };
});
