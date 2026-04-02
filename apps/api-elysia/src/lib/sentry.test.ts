import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiSentryRelease, sanitizeApiSentryEvent } from './sentry';

test('resolveApiSentryRelease prefers explicit release and falls back to api-dev', () => {
  assert.equal(resolveApiSentryRelease('api-123'), 'api-123');
  assert.equal(resolveApiSentryRelease(undefined), 'api-dev');
});

test('sanitizeApiSentryEvent redacts auth, cookies, signed urls, and sensitive payload keys', () => {
  const input = {
    request: {
      headers: {
        authorization: 'Bearer token-value',
        cookie: 'sid=abc',
      },
      data: {
        token: 'raw-token',
        content: 'x'.repeat(800),
      },
      url: 'https://api.example.com/storage/sign?signature=raw-signature',
    },
    contexts: {
      requestBody: {
        authorization: 'nested-secret',
      },
    },
  };

  const sanitized = sanitizeApiSentryEvent(input);

  assert.equal(sanitized.request?.headers?.authorization, '[REDACTED]');
  assert.equal(sanitized.request?.headers?.cookie, '[REDACTED]');
  assert.equal(sanitized.request?.url, 'https://api.example.com/storage/sign?[REDACTED]');
  assert.equal(sanitized.request?.data?.token, '[REDACTED]');
  assert.equal(sanitized.request?.data?.content, '[TRUNCATED]');
  assert.equal(sanitized.contexts?.requestBody?.authorization, '[REDACTED]');
});
