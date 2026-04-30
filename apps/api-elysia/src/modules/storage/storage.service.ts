import { randomBytes, randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import COS from 'cos-nodejs-sdk-v5';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { isPublicId } from '../../lib/public-id';

export class StorageService {
  private readonly client: COS | null;

  constructor() {
    if (!env.cosSecretId || !env.cosSecretKey || !env.cosBucket || !env.cosRegion) {
      this.client = null;
      return;
    }

    this.client = new COS({
      SecretId: env.cosSecretId,
      SecretKey: env.cosSecretKey,
    });
  }

  isConfigured() {
    return this.client !== null;
  }

  async uploadFile(file: File, folder = 'misc') {
    this.assertConfigured();

    if (!file.size) {
      throw new HttpError(400, '请选择要上传的文件');
    }

    const key = this.buildObjectKey(folder, file.name);
    const body = Buffer.from(await file.arrayBuffer());
    const contentType = file.type || 'application/octet-stream';

    await new Promise<void>((resolve, reject) => {
      this.client!.putObject(
        {
          Bucket: env.cosBucket,
          Region: env.cosRegion,
          Key: key,
          Body: body,
          ContentType: contentType,
        },
        (error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        },
      );
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'COS 上传失败';
      throw new HttpError(502, `COS 上传失败：${message}`);
    });

    return {
      key,
      url: this.getPublicObjectUrl(key),
      contentType,
      size: file.size,
    };
  }

  async uploadCourseCover(file: File, coursePublicId: string) {
    this.assertConfigured();

    if (!file.size) {
      throw new HttpError(400, '请选择要上传的文件');
    }

    if (!isPublicId('course', coursePublicId)) {
      throw new HttpError(400, '课程标识格式不正确');
    }

    const contentType = file.type || 'application/octet-stream';
    const key = await this.buildUniqueCourseCoverObjectKey(coursePublicId, file.name);
    const body = Buffer.from(await file.arrayBuffer());

    await this.putObject(key, body, contentType);

    return {
      key,
      url: this.getPublicObjectUrl(key),
      contentType,
      size: file.size,
    };
  }

  async putCourseCover(coursePublicId: string, body: Buffer, fileName: string, contentType = 'application/octet-stream') {
    this.assertConfigured();

    if (!isPublicId('course', coursePublicId)) {
      throw new HttpError(400, '课程标识格式不正确');
    }

    const key = await this.buildUniqueCourseCoverObjectKey(coursePublicId, fileName);
    await this.putObject(key, body, contentType);

    return {
      key,
      url: this.getPublicObjectUrl(key),
      contentType,
      size: body.length,
    };
  }

  async putObject(key: string, body: Buffer, contentType = 'application/octet-stream') {
    this.assertConfigured();

    if (!key.trim()) {
      throw new HttpError(400, '对象键不能为空');
    }

    await new Promise<void>((resolve, reject) => {
      this.client!.putObject(
        {
          Bucket: env.cosBucket,
          Region: env.cosRegion,
          Key: key,
          Body: body,
          ContentType: contentType,
        },
        (error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        },
      );
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'COS 上传失败';
      throw new HttpError(502, `COS 上传失败：${message}`);
    });
  }

  async headObject(key: string) {
    this.assertConfigured();

    if (!key.trim()) {
      throw new HttpError(400, '对象键不能为空');
    }

    return new Promise<boolean>((resolve, reject) => {
      this.client!.headObject(
        {
          Bucket: env.cosBucket,
          Region: env.cosRegion,
          Key: key,
        },
        (error) => {
          if (!error) {
            resolve(true);
            return;
          }

          const statusCode = Number((error as { statusCode?: number }).statusCode);
          if (statusCode === 404) {
            resolve(false);
            return;
          }

          reject(error);
        },
      );
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'COS 查询失败';
      throw new HttpError(502, `COS 查询失败：${message}`);
    });
  }

  async getObjectBuffer(key: string) {
    this.assertConfigured();

    if (!key.trim()) {
      throw new HttpError(400, '对象键不能为空');
    }

    return new Promise<Buffer>((resolve, reject) => {
      this.client!.getObject(
        {
          Bucket: env.cosBucket,
          Region: env.cosRegion,
          Key: key,
        },
        (error, data) => {
          if (error) {
            reject(error);
            return;
          }

          const body = data?.Body;
          if (Buffer.isBuffer(body)) {
            resolve(body);
            return;
          }

          if (typeof body === 'string') {
            resolve(Buffer.from(body));
            return;
          }

          if (ArrayBuffer.isView(body)) {
            resolve(Buffer.from(body));
            return;
          }

          reject(new Error('COS 返回的对象内容为空'));
        },
      );
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'COS 读取失败';
      throw new HttpError(502, `COS 读取失败：${message}`);
    });
  }

  async getSignedObjectUrl(key: string, expiresInSeconds = 60 * 60) {
    this.assertConfigured();

    if (!key.trim()) {
      throw new HttpError(400, '对象键不能为空');
    }

    return new Promise<string>((resolve, reject) => {
      this.client!.getObjectUrl(
        {
          Bucket: env.cosBucket,
          Region: env.cosRegion,
          Key: key,
          Sign: true,
          Expires: expiresInSeconds,
        },
        (error, data) => {
          if (error) {
            reject(error);
            return;
          }

          resolve(data.Url);
        },
      );
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'COS 签名失败';
      throw new HttpError(502, `COS 签名失败：${message}`);
    });
  }

  getPublicObjectUrl(key: string) {
    this.assertConfigured();

    if (!key.trim()) {
      throw new HttpError(400, '对象键不能为空');
    }

    if (env.cosPublicBaseUrl) {
      return `${env.cosPublicBaseUrl}/${this.encodeObjectKeyForUrl(key)}`;
    }

    return `https://${env.cosBucket}.cos.${env.cosRegion}.myqcloud.com/${this.encodeObjectKeyForUrl(key)}`;
  }

  private buildObjectKey(folder: string, fileName: string) {
    const safeFolder = this.normalizeFolder(folder);
    const safeExtension = this.normalizeExtension(fileName);
    const datePrefix = new Date().toISOString().slice(0, 10).replace(/-/g, '/');
    return `${safeFolder}/${datePrefix}/${randomUUID()}${safeExtension}`;
  }

  private async buildUniqueCourseCoverObjectKey(coursePublicId: string, fileName: string) {
    const safeExtension = this.normalizeExtension(fileName);

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const key = `course-covers/${coursePublicId}/${this.createShortId()}${safeExtension}`;
      if (!(await this.headObject(key))) return key;
    }

    throw new HttpError(500, '生成课程封面路径失败，请重试');
  }

  private createShortId() {
    return randomBytes(6).toString('base64url');
  }

  private normalizeFolder(folder: string) {
    const normalized = folder
      .trim()
      .replace(/\\/g, '/')
      .replace(/[^a-zA-Z0-9/_-]/g, '')
      .replace(/\/+/g, '/')
      .replace(/^\/|\/$/g, '');

    return normalized || 'misc';
  }

  private normalizeExtension(fileName: string) {
    const extension = extname(fileName || '').toLowerCase();
    if (!extension || extension.length > 10) return '';
    return extension.replace(/[^a-z0-9.]/g, '');
  }

  private encodeObjectKeyForUrl(key: string) {
    return key
      .split('/')
      .filter(Boolean)
      .map((segment) => encodeURIComponent(segment))
      .join('/');
  }

  private assertConfigured() {
    if (!this.client) {
      throw new HttpError(500, 'COS 未配置，请先设置 COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION');
    }
  }

}
