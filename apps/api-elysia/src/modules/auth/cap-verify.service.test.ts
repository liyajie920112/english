import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { CapVerifyService } from './cap-verify.service';

test('CapVerifyService 使用 secret 和 response 调用 siteverify', async () => {
  const service = new CapVerifyService();
  const originalFetch = global.fetch;
  const originalSecretKey = env.capSecretKey;
  const originalSiteverifyUrl = env.capSiteverifyUrl;

  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];

  env.capSecretKey = 'sk_test_123';
  env.capSiteverifyUrl = 'https://cap.example.com/siteverify';
  global.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      body: JSON.parse(String(init?.body || '{}')) as Record<string, unknown>,
    });
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    await service.verifyToken('sitekey:token:proof');
    assert.deepEqual(requests, [
      {
        url: 'https://cap.example.com/siteverify',
        body: {
          secret: 'sk_test_123',
          response: 'sitekey:token:proof',
        },
      },
    ]);
  } finally {
    global.fetch = originalFetch;
    env.capSecretKey = originalSecretKey;
    env.capSiteverifyUrl = originalSiteverifyUrl;
  }
});

test('CapVerifyService 将过期或重复 token 映射为可重试错误', async () => {
  const service = new CapVerifyService();
  const originalFetch = global.fetch;
  const originalSecretKey = env.capSecretKey;
  const originalSiteverifyUrl = env.capSiteverifyUrl;

  env.capSecretKey = 'sk_test_123';
  env.capSiteverifyUrl = 'https://cap.example.com/siteverify';
  global.fetch = async () =>
    new Response(JSON.stringify({ success: false, error: 'Token not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    });

  try {
    await assert.rejects(
      () => service.verifyToken('sitekey:token:proof'),
      (error: unknown) => {
        assert.ok(error instanceof HttpError);
        assert.equal(error.status, 400);
        assert.equal(error.message, '安全验证已失效，请重新获取验证码');
        return true;
      },
    );
  } finally {
    global.fetch = originalFetch;
    env.capSecretKey = originalSecretKey;
    env.capSiteverifyUrl = originalSiteverifyUrl;
  }
});
