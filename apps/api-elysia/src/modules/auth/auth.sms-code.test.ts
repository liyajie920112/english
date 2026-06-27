import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpError } from '../../lib/http';
import { AuthService } from './auth.service';

function createAuthService() {
  const service = new AuthService() as any;
  service.findUserByAccount = async () => null;
  service.generateVerifyCode = () => '246810';
  service.sendEmailCode = async () => {};
  Object.defineProperty(service, 'smsService', {
    configurable: true,
    value: {
      assertSmsSendReady() {},
      async sendCode(options: Record<string, unknown>) {
        return {
          channel: 'sms',
          provider: 'test-fallback',
          options,
        };
      },
    },
  });
  Object.defineProperty(service, 'capVerifyService', {
    configurable: true,
    value: {
      async verifyToken() {},
    },
  });
  return service as AuthService & Record<string, any>;
}

test('手机号发送验证码缺少 captchaToken 时会被拦截', async () => {
  const service = createAuthService();
  let verifiedToken = '__unset__';

  Object.defineProperty(service, 'capVerifyService', {
    configurable: true,
    value: {
      async verifyToken(token: string) {
        verifiedToken = token;
        if (!token) {
          throw new HttpError(400, '请先完成安全验证');
        }
      },
    },
  });

  await assert.rejects(
    () => service.sendSmsCode({ account: '13800138001', scene: 'login' } as any),
    (error: unknown) => {
      assert.ok(error instanceof HttpError);
      assert.equal(error.status, 400);
      assert.equal(error.message, '请先完成安全验证');
      return true;
    },
  );

  assert.equal(verifiedToken, '');
});

test('手机号发送验证码在 cap 校验通过后继续发短信', async () => {
  const service = createAuthService();
  let verifiedToken = '';
  let sendPayload: Record<string, unknown> | null = null;

  Object.defineProperty(service, 'capVerifyService', {
    configurable: true,
    value: {
      async verifyToken(token: string) {
        verifiedToken = token;
      },
    },
  });
  Object.defineProperty(service, 'smsService', {
    configurable: true,
    value: {
      assertSmsSendReady() {},
      async sendCode(options: Record<string, unknown>) {
        sendPayload = options;
        return { channel: 'sms', provider: 'test-fallback' };
      },
    },
  });

  const result = await service.sendSmsCode({
    account: '13800138002',
    scene: 'register',
    captchaToken: 'sitekey:token:proof',
  } as any);

  assert.equal(verifiedToken, 'sitekey:token:proof');
  assert.deepEqual(sendPayload, {
    phone: '13800138002',
    code: '246810',
    scene: 'register',
  });
  assert.equal(result.success, true);
  assert.equal(result.channel, 'sms');
});

test('邮箱验证码发送不要求 captchaToken', async () => {
  const service = createAuthService();
  let capCalled = false;
  let emailSentTo = '';

  Object.defineProperty(service, 'capVerifyService', {
    configurable: true,
    value: {
      async verifyToken() {
        capCalled = true;
      },
    },
  });
  (service as any).sendEmailCode = async (email: string) => {
    emailSentTo = email;
  };

  const result = await service.sendSmsCode({
    account: 'learner@example.com',
    scene: 'login',
  } as any);

  assert.equal(capCalled, false);
  assert.equal(emailSentTo, 'learner@example.com');
  assert.equal(result.success, true);
  assert.equal(result.channel, 'email');
});
