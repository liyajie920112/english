import { ref } from 'vue';
import type { RouteLocationNormalizedLoaded, Router } from 'vue-router';

const DEFAULT_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const ENTRY_SCRIPT_PATTERN = /\/assets\/(?:index|app)-[^/]+\.js(?:[?#].*)?$/i;

const hasUpdate = ref(false);

let initialized = false;
let checking = false;
let currentEntryScript: string | null = null;
let checkTimer: number | null = null;
let teardownRouteHook: (() => void) | null = null;
let visibilityHandler: (() => void) | null = null;

function resolveCheckIntervalMs() {
  const raw = Number(import.meta.env.VITE_VERSION_CHECK_INTERVAL_MS);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_CHECK_INTERVAL_MS;
  return Math.max(60_000, raw);
}

function normalizeScriptPath(src: string | null | undefined) {
  if (!src || typeof window === 'undefined') return null;
  try {
    const url = new URL(src, window.location.origin);
    return url.pathname;
  } catch {
    return null;
  }
}

function pickEntryScript(sources: string[]) {
  const normalized = sources.map((item) => normalizeScriptPath(item)).filter((item): item is string => Boolean(item));
  const preferred = normalized.find((item) => ENTRY_SCRIPT_PATTERN.test(item));
  if (preferred) return preferred;
  return normalized.find((item) => item.includes('/assets/') && item.endsWith('.js')) || null;
}

function resolveEntryScriptFromDom() {
  if (typeof document === 'undefined') return null;
  const scripts = Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]'));
  const sources = scripts.map((item) => item.getAttribute('src') || '').filter(Boolean);
  return pickEntryScript(sources);
}

function resolveEntryScriptFromHtml(html: string) {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const scripts = Array.from(doc.querySelectorAll<HTMLScriptElement>('script[type="module"][src]'));
  const sources = scripts.map((item) => item.getAttribute('src') || '').filter(Boolean);
  return pickEntryScript(sources);
}

function isLoginRoute(route: RouteLocationNormalizedLoaded) {
  return route.name === 'login' || route.path === '/login';
}

function stopPolling() {
  if (checkTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(checkTimer);
  }
  checkTimer = null;
}

function startPolling() {
  if (typeof window === 'undefined' || hasUpdate.value || checkTimer !== null) return;
  const intervalMs = resolveCheckIntervalMs();
  checkTimer = window.setInterval(() => {
    void checkForUpdate();
  }, intervalMs);
}

async function checkForUpdate() {
  if (typeof window === 'undefined' || checking || hasUpdate.value) return;
  if (!currentEntryScript) {
    currentEntryScript = resolveEntryScriptFromDom();
  }
  if (!currentEntryScript) return;

  checking = true;
  try {
    const response = await fetch(`/index.html?__vcheck=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'cache-control': 'no-cache',
      },
    });
    if (!response.ok) return;

    const html = await response.text();
    const latestEntryScript = resolveEntryScriptFromHtml(html);
    if (!latestEntryScript) return;

    if (latestEntryScript !== currentEntryScript) {
      hasUpdate.value = true;
      stopPolling();
    }
  } catch {
    // 忽略检查异常，等待下次轮询或前台恢复后重试。
  } finally {
    checking = false;
  }
}

function handleRouteChange(route: RouteLocationNormalizedLoaded) {
  if (isLoginRoute(route)) {
    stopPolling();
    return;
  }
  if (hasUpdate.value) return;

  void checkForUpdate();
  startPolling();
}

function initAppVersionNotifier(router: Router) {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  currentEntryScript = resolveEntryScriptFromDom();
  void router.isReady().then(() => {
    handleRouteChange(router.currentRoute.value);
  });

  teardownRouteHook = router.afterEach((to) => {
    handleRouteChange(to);
  });

  visibilityHandler = () => {
    if (document.visibilityState !== 'visible') return;
    const route = router.currentRoute.value;
    if (isLoginRoute(route) || hasUpdate.value) return;
    void checkForUpdate();
  };
  document.addEventListener('visibilitychange', visibilityHandler);
}

function refreshToLatest() {
  if (typeof window === 'undefined') return;
  window.location.reload();
}

function disposeAppVersionNotifier() {
  stopPolling();
  if (teardownRouteHook) teardownRouteHook();
  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler);
  }
  teardownRouteHook = null;
  visibilityHandler = null;
  initialized = false;
}

export function useAppVersionNotifier() {
  return {
    hasUpdate,
    refreshToLatest,
  };
}

export { initAppVersionNotifier, disposeAppVersionNotifier };
