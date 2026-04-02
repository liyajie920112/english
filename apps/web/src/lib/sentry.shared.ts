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

export function sanitizeWebSentryEvent<T extends Record<string, any>>(event: T): T {
  return sanitizeValue(undefined, event) as T;
}

export function resolveWebSentryRelease(release?: string | null, fallback = 'web-dev') {
  const normalized = release?.trim();
  if (normalized) return normalized;
  return fallback;
}
