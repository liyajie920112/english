import tencentcloud from 'tencentcloud-sdk-nodejs';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';

type SmsScene = 'login' | 'register' | 'reset-password';

type SendSmsCodeOptions = {
  phone: string;
  code: string;
  scene: SmsScene;
};

type SendSmsCodeResult = {
  channel: 'sms';
  provider: 'tencent' | 'test-fallback';
};

type SmsClient = InstanceType<typeof tencentcloud.sms.v20210111.Client>;

function isPhoneAccount(value: string) {
  return /^1\d{10}$/.test(value);
}

function maskPhoneAccount(phone: string) {
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

function resolveTencentSmsErrorMessage(error: unknown) {
  const payload = error as {
    message?: string;
    code?: string;
    requestId?: string;
    Response?: {
      Error?: {
        Code?: string;
        Message?: string;
      };
      RequestId?: string;
    };
  };
  const code = payload?.Response?.Error?.Code || payload?.code || '';
  const message = payload?.Response?.Error?.Message || payload?.message || '';
  const requestId = payload?.Response?.RequestId || payload?.requestId || '';

  if (code) {
    return `短信发送失败(${code})${message ? `：${message}` : ''}${requestId ? ` [${requestId}]` : ''}`;
  }
  return `短信发送失败${message ? `：${message}` : ''}`;
}

export class SmsService {
  private client: SmsClient | null = null;

  private isTencentConfigured() {
    return Boolean(
      env.tencentSmsSecretId &&
        env.tencentSmsSecretKey &&
        env.tencentSmsSdkAppId &&
        env.tencentSmsSignName &&
        env.tencentSmsTemplateIdLogin,
    );
  }

  private isFallbackAllowed() {
    return env.authSmsAllowTestFallback && (env.isDevelopment || env.isTest);
  }

  private shouldUseFallback() {
    if (env.authSmsProvider && env.authSmsProvider !== 'tencent') {
      throw new HttpError(500, `不支持的短信服务商配置: ${env.authSmsProvider}`);
    }
    return !this.isTencentConfigured() && this.isFallbackAllowed();
  }

  private getClient() {
    if (this.client) return this.client;

    if (!this.isTencentConfigured()) {
      throw new HttpError(500, '短信服务未配置，请先设置腾讯云短信环境变量');
    }

    const SmsClientCtor = tencentcloud.sms.v20210111.Client;
    this.client = new SmsClientCtor({
      credential: {
        secretId: env.tencentSmsSecretId,
        secretKey: env.tencentSmsSecretKey,
      },
      region: env.tencentSmsRegion,
      profile: {
        signMethod: 'TC3-HMAC-SHA256',
        httpProfile: {
          endpoint: 'sms.tencentcloudapi.com',
        },
      },
    });
    return this.client;
  }

  assertSmsSendReady() {
    if (this.shouldUseFallback()) return;
    if (!this.isTencentConfigured()) {
      throw new HttpError(500, '短信服务未配置，请先设置腾讯云短信环境变量');
    }
    if (env.isProduction && env.authSmsAllowTestFallback) {
      throw new HttpError(500, '生产环境不允许短信测试码回退，请关闭 AUTH_SMS_ALLOW_TEST_FALLBACK');
    }
  }

  async sendCode(options: SendSmsCodeOptions): Promise<SendSmsCodeResult> {
    const { phone, code, scene } = options;
    if (!isPhoneAccount(phone)) {
      throw new HttpError(400, '请输入正确的手机号');
    }

    if (this.shouldUseFallback()) {
      console.info(`[auth:sms:fallback] scene=${scene} phone=${maskPhoneAccount(phone)} code=${code}`);
      return { channel: 'sms', provider: 'test-fallback' };
    }

    this.assertSmsSendReady();
    const client = this.getClient();

    try {
      const response = await client.SendSms({
        PhoneNumberSet: [`+86${phone}`],
        SmsSdkAppId: env.tencentSmsSdkAppId,
        SignName: env.tencentSmsSignName,
        TemplateId: env.tencentSmsTemplateIdLogin,
        TemplateParamSet: [code],
      });

      const status = response?.SendStatusSet?.[0];
      if (!status || status.Code !== 'Ok') {
        const providerMessage = status?.Message?.trim() || '未知错误';
        throw new HttpError(502, `短信发送失败(${status?.Code || 'Unknown'})：${providerMessage}`);
      }
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(502, resolveTencentSmsErrorMessage(error));
    }

    return { channel: 'sms', provider: 'tencent' };
  }
}
