import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveWebSentryRelease, sanitizeWebSentryEvent } from '../src/lib/sentry.shared';

test('resolveWebSentryRelease prefers explicit release and falls back to dev label', () => {
  assert.equal(resolveWebSentryRelease('web-123', 'web-dev'), 'web-123');
  assert.equal(resolveWebSentryRelease('', 'web-dev'), 'web-dev');
});

test('sanitizeWebSentryEvent redacts auth headers, cookies, signed urls, and long payloads', () => {
  const input = {
    request: {
      url: 'https://cdn.example.com/file.mp3?sign=abc123&token=secret',
      headers: {
        Authorization: 'Bearer token-value',
        Cookie: 'sid=abc',
      },
      data: {
        transcript: 'x'.repeat(600),
        nested: {
          token: 'raw-token',
        },
      },
    },
    extra: {
      cosUrl: 'https://cos.example.com/demo.wav?signature=very-secret',
    },
  };

  const sanitized = sanitizeWebSentryEvent(input);

  assert.equal(sanitized.request?.headers?.Authorization, '[REDACTED]');
  assert.equal(sanitized.request?.headers?.Cookie, '[REDACTED]');
  assert.equal(sanitized.request?.url, 'https://cdn.example.com/file.mp3?[REDACTED]');
  assert.equal(sanitized.extra?.cosUrl, 'https://cos.example.com/demo.wav?[REDACTED]');
  assert.equal(sanitized.request?.data?.nested?.token, '[REDACTED]');
  assert.equal(sanitized.request?.data?.transcript, '[TRUNCATED]');
});
