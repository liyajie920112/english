/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_AGENTATION_ENDPOINT?: string;
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_SENTRY_ENVIRONMENT?: string;
  readonly VITE_APP_RELEASE?: string;
  readonly VITE_CAP_API_ENDPOINT?: string;
  readonly VITE_VERSION_CHECK_INTERVAL_MS?: string;
  readonly VITE_ABNORMAL_GUARD_ENABLED?: string;
  readonly VITE_ABNORMAL_GUARD_SCORE_THRESHOLD?: string;
  readonly VITE_ABNORMAL_GUARD_CONFIRM_MS?: string;
  readonly VITE_ABNORMAL_GUARD_REDIRECT_SECONDS?: string;
}

declare const __APP_VERSION__: string;
