import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';

type CapSiteverifyResponse = {
  success?: boolean;
  error?: string;
};

function normalizeCapErrorMessage(value: unknown) {
  return String(value || '').trim();
}

export class CapVerifyService {
  private getConfig() {
    const secretKey = env.capSecretKey.trim();
    const siteverifyUrl = env.capSiteverifyUrl.trim();

    if (!secretKey || !siteverifyUrl) {
      throw new HttpError(500, '短信安全验证未配置，请先设置 CAP_SECRET_KEY 和 CAP_SITEVERIFY_URL');
    }

    return { secretKey, siteverifyUrl };
  }

  private toHttpError(status: number, message: string) {
    if (status === 400) {
      return new HttpError(400, '安全验证请求无效，请重新获取验证码');
    }
    if (status === 403 || status === 404) {
      if (message.includes('secret') || message.includes('site key')) {
        return new HttpError(500, '短信安全验证配置错误，请检查 CAP 服务密钥');
      }
      return new HttpError(400, '安全验证已失效，请重新获取验证码');
    }
    return new HttpError(502, '安全验证服务异常，请稍后再试');
  }

  async verifyToken(token: string) {
    const normalizedToken = String(token || '').trim();
    if (!normalizedToken) {
      throw new HttpError(400, '请先完成安全验证');
    }

    const { secretKey, siteverifyUrl } = this.getConfig();

    let response: Response;
    try {
      response = await fetch(siteverifyUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          secret: secretKey,
          response: normalizedToken,
        }),
      });
    } catch (error) {
      console.error('[auth:cap] siteverify request failed', error);
      throw new HttpError(502, '安全验证服务异常，请稍后再试');
    }

    let payload: CapSiteverifyResponse | null = null;
    try {
      payload = (await response.json()) as CapSiteverifyResponse;
    } catch (error) {
      console.error('[auth:cap] siteverify response parse failed', error);
      throw new HttpError(502, '安全验证服务异常，请稍后再试');
    }

    if (payload?.success === true) {
      return;
    }

    throw this.toHttpError(response.status, normalizeCapErrorMessage(payload?.error));
  }
}
