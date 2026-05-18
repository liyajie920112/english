import type { App } from 'vue';
import { watch } from 'vue';
import * as Sentry from '@sentry/vue';
import type { Router } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import { resolveWebSentryRelease as resolveWebSentryReleaseBase, sanitizeWebSentryEvent } from './sentry.shared';

export { sanitizeWebSentryEvent } from './sentry.shared';

export function resolveWebSentryRelease(release?: string | null) {
  return resolveWebSentryReleaseBase(release, typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'web-dev');
}

function resolveWebSentryEnvironment() {
  return import.meta.env.VITE_SENTRY_ENVIRONMENT?.trim() || import.meta.env.MODE || 'development';
}

function resolveWebTraceSampleRate(environment: string) {
  void environment;
  return 0;
}

function sentryEnabled() {
  return Boolean(Sentry.getClient());
}

function isExpectedAuthNoise(event: Sentry.Event, hint?: Sentry.EventHint) {
  const original = (hint?.originalException || null) as
    | {
        response?: { status?: number; data?: { message?: string } };
        message?: string;
      }
    | null;
  const status = Number(original?.response?.status || 0);
  const message =
    String(original?.response?.data?.message || '') ||
    String(original?.message || '') ||
    String(event.message || '') ||
    String(event.exception?.values?.[0]?.value || '');
  if (status === 401) return true;
  return /未登录|登录已失效|其他设备登录|重新登录/.test(message);
}

export function captureWebHttpError(error: unknown, context?: { feature?: string }) {
  if (!sentryEnabled()) return;

  const axiosError = error as {
    config?: { method?: string; url?: string };
    response?: { status?: number; data?: unknown };
    message?: string;
  };
  const status = axiosError.response?.status;
  if (typeof status === 'number' && status < 500) return;

  Sentry.withScope((scope) => {
    scope.setTag('layer', 'http');
    if (context?.feature) scope.setTag('feature', context.feature);
    if (axiosError.config?.method) scope.setTag('method', axiosError.config.method.toUpperCase());
    if (typeof status === 'number') scope.setLevel('error');
    if (axiosError.config?.url) {
      const sanitized = sanitizeWebSentryEvent({
        request: {
          url: axiosError.config.url,
          method: axiosError.config.method?.toUpperCase(),
          status,
        },
      });
      scope.setContext('request', {
        url: sanitized.request?.url,
        method: sanitized.request?.method,
        status: sanitized.request?.status,
      });
    }
    Sentry.captureException(error);
  });
}

export function initWebSentry(app: App, router: Router) {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return;

  const environment = resolveWebSentryEnvironment();

  Sentry.init({
    app,
    dsn,
    environment,
    release: resolveWebSentryRelease(import.meta.env.VITE_APP_RELEASE),
    tracesSampleRate: resolveWebTraceSampleRate(environment),
    integrations: [],
    beforeSend(event, hint) {
      if (isExpectedAuthNoise(event, hint)) return null;
      return sanitizeWebSentryEvent(event);
    },
  });

  const auth = useAuth();
  void auth.ensureAuthLoaded();
  watch(
    auth.currentUser,
    (user) => {
      if (!user) {
        Sentry.setUser(null);
        return;
      }
      Sentry.setUser({
        username: user.name,
      });
    },
    { immediate: true },
  );
}
