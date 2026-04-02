import * as Sentry from '@sentry/node';
import { env } from './env';

const REDACTED = '[REDACTED]';
const TRUNCATED = '[TRUNCATED]';
const MAX_STRING_LENGTH = 500;
const SENSITIVE_KEY_RE = /(authorization|cookie|token|password|secret|signature|sign)/i;

function redactUrl(url: string) {
  const questionMark = url.indexOf('?');
  if (questionMark === -1) return url;
  return `${url.slice(0, questionMark)}?[REDACTED]`;
}

function sanitizeValue(key: string | undefined, value: unknown): unknown {
  if (value == null) return value;

  if (typeof value === 'string') {
    if (SENSITIVE_KEY_RE.test(key ?? '')) return REDACTED;
    if (/^https?:\/\//i.test(value) && value.includes('?')) return redactUrl(value);
    if (value.length > MAX_STRING_LENGTH) return TRUNCATED;
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(key, item));
  }

  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([nestedKey, nestedValue]) => [
        nestedKey,
        sanitizeValue(nestedKey, nestedValue),
      ]),
    );
  }

  return value;
}

export function sanitizeApiSentryEvent<T extends Record<string, any>>(event: T): T {
  return sanitizeValue(undefined, event) as T;
}

export function resolveApiSentryRelease(release?: string | null) {
  const normalized = release?.trim();
  if (normalized) return normalized;
  return process.env.npm_package_version?.trim() || 'api-dev';
}

function resolveApiSentryEnvironment() {
  return env.sentryEnvironment || process.env.NODE_ENV || 'development';
}

function resolveApiTraceSampleRate(environment: string) {
  if (environment === 'production') return 0.1;
  if (environment === 'staging') return 0.35;
  return 0;
}

function inferModuleFromPath(path?: string) {
  if (!path) return 'unknown';
  const [, firstSegment] = path.split('/');
  return firstSegment || 'root';
}

function sentryEnabled() {
  return Boolean(Sentry.getClient());
}

export function initApiSentry() {
  if (!env.sentryDsn) return false;

  const environment = resolveApiSentryEnvironment();

  Sentry.init({
    dsn: env.sentryDsn,
    environment,
    release: resolveApiSentryRelease(env.appRelease),
    tracesSampleRate: resolveApiTraceSampleRate(environment),
    beforeSend(event) {
      return sanitizeApiSentryEvent(event);
    },
  });

  return true;
}

export function captureApiException(
  error: unknown,
  context: {
    status?: number;
    path?: string;
    method?: string;
  } = {},
) {
  if (!sentryEnabled()) return;
  if ((context.status ?? 500) < 500) return;

  Sentry.withScope((scope) => {
    scope.setTag('module', inferModuleFromPath(context.path));
    if (context.path) scope.setTag('route', context.path);
    if (context.method) scope.setTag('method', context.method.toUpperCase());
    scope.setLevel('error');
    Sentry.captureException(error);
  });
}
