import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { StorageService } from '../storage/storage.service';
import { toSentenceApiShape } from '../sentences/sentence-structure';
import { AuthService } from '../auth/auth.service';
import { CHAPTER_SECURE_PUBLISH_STATUS } from '../../constants/chapter-secure-status';

type SecureSession = {
  ticket: string;
  userId: number;
  chapterPublicId: string;
  deviceHash: string;
  nonce: string;
  expiresAt: number;
  used: boolean;
  createdAt: number;
};

const secureSessionStore = new Map<string, SecureSession>();

function toBase64Url(value: Buffer) {
  return value
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(value: string) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, 'base64');
}

function normalizeJsonForEncryption(value: unknown) {
  return JSON.stringify(value);
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [key, item] of secureSessionStore.entries()) {
    if (item.expiresAt <= now) secureSessionStore.delete(key);
  }
}

function safeDeviceHash(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}

export class ChapterSecureService {
  private readonly storage = new StorageService();
  private readonly authService = new AuthService();

  private assertSecureEnabled() {
    if (!env.chapterSecureModeEnabled || env.chapterSecureForceFallback) {
      throw new HttpError(404, '章节安全链路未启用');
    }
    if (!env.chapterSecureKek) {
      throw new HttpError(500, '章节安全密钥未配置');
    }
    if (!this.storage.isConfigured()) {
      throw new HttpError(500, 'COS 未配置，无法使用章节安全链路');
    }
  }

  private kekBuffer() {
    return createHash('sha256').update(env.chapterSecureKek).digest();
  }

  private wrapDek(dek: Buffer) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.kekBuffer(), iv);
    const encrypted = Buffer.concat([cipher.update(dek), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${toBase64Url(iv)}.${toBase64Url(tag)}.${toBase64Url(encrypted)}`;
  }

  private unwrapDek(value: string) {
    const [ivPart, tagPart, dataPart] = value.split('.');
    if (!ivPart || !tagPart || !dataPart) throw new HttpError(500, 'wrappedDek 格式不正确');
    const iv = fromBase64Url(ivPart);
    const tag = fromBase64Url(tagPart);
    const encrypted = fromBase64Url(dataPart);
    const decipher = createDecipheriv('aes-256-gcm', this.kekBuffer(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }

  private buildAad(chapterPublicId: string, version: number, schemaVersion = 1) {
    return `chapter:${chapterPublicId}|version:${version}|schema:${schemaVersion}`;
  }

  private buildChapterPayload(sentences: unknown[], chapterPublicId: string) {
    return {
      schemaVersion: 1,
      chapterPublicId,
      exportedAt: new Date().toISOString(),
      sentences,
    };
  }

  private async readChapterWithSentences(chapterPublicId: string) {
    const chapter = await prisma.chapter.findFirst({
      where: { publicId: chapterPublicId, deletedAt: null },
      include: {
        sentences: {
          where: { deletedAt: null, publicId: { not: null } },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!chapter) throw new HttpError(404, '章节不存在');
    return chapter;
  }

  private async resolvePublishVersion(chapterId: number) {
    if (!env.chapterSecureVersioningEnabled) return 1;

    const last = await prisma.chapterSecurePayload.findFirst({
      where: { chapterId },
      orderBy: [{ version: 'desc' }],
      select: { version: true },
    });
    return (last?.version ?? 0) + 1;
  }

  async publishChapterPayload(authorization: string | undefined, chapterPublicId: string) {
    this.assertSecureEnabled();
    await this.authService.requireUser(authorization);

    const chapter = await this.readChapterWithSentences(chapterPublicId);
    const sentences = chapter.sentences.map((item) => {
      const shaped = toSentenceApiShape(item);
      const { id: _id, chapterId: _chapterId, ...rest } = shaped;
      return {
        publicId: item.publicId,
        ...rest,
        chapterPublicId,
      };
    });

    const version = await this.resolvePublishVersion(chapter.id);
    const aad = this.buildAad(chapterPublicId, version, 1);
    const plainPayload = this.buildChapterPayload(sentences, chapterPublicId);
    const plainText = normalizeJsonForEncryption(plainPayload);
    const plainBuffer = Buffer.from(plainText, 'utf8');
    const contentHash = createHash('sha256').update(plainBuffer).digest('hex');

    const dek = randomBytes(32);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', dek, iv);
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
    const tag = cipher.getAuthTag();
    const cipherWithTag = Buffer.concat([encrypted, tag]);

    const cosKey = `chapter-payloads/${chapterPublicId}/${version}.bin`;
    await this.storage.putObject(cosKey, cipherWithTag, 'application/octet-stream');

    await prisma.$transaction(async (tx) => {
      await tx.chapterSecurePayload.updateMany({
        where: { chapterId: chapter.id, status: 'active' },
        data: { status: 'inactive' },
      });

      const payloadData = {
        chapterId: chapter.id,
        version,
        cosKey,
        iv: toBase64Url(iv),
        aad,
        wrappedDek: this.wrapDek(dek),
        contentHash,
        payloadSize: cipherWithTag.length,
        status: 'active',
      } as const;

      if (env.chapterSecureVersioningEnabled) {
        await tx.chapterSecurePayload.create({ data: payloadData });
      } else {
        await tx.chapterSecurePayload.upsert({
          where: {
            chapterId_version: {
              chapterId: chapter.id,
              version,
            },
          },
          create: payloadData,
          update: {
            cosKey,
            iv: toBase64Url(iv),
            aad,
            wrappedDek: this.wrapDek(dek),
            contentHash,
            payloadSize: cipherWithTag.length,
            status: 'active',
          },
        });
      }

      await tx.chapter.update({
        where: { id: chapter.id },
        data: { securePublishStatus: CHAPTER_SECURE_PUBLISH_STATUS.PUBLISHED },
      });
    });

    return {
      chapterPublicId,
      version,
      cosKey,
      payloadSize: cipherWithTag.length,
      contentHash,
      sentenceCount: sentences.length,
    };
  }

  async createSecureSession(authorization: string | undefined, input: { chapterPublicId: string; deviceId?: string }, userAgent?: string) {
    this.assertSecureEnabled();
    const user = await this.authService.requireUser(authorization);

    const chapter = await prisma.chapter.findFirst({
      where: { publicId: input.chapterPublicId, deletedAt: null },
      select: { publicId: true },
    });
    if (!chapter) throw new HttpError(404, '章节不存在');

    cleanupExpiredSessions();
    const now = Date.now();
    const recentCount = Array.from(secureSessionStore.values()).filter(
      (item) => item.userId === user.id && item.createdAt > now - 60_000,
    ).length;
    if (recentCount >= Math.max(1, env.chapterSecureSessionRateLimit)) {
      throw new HttpError(429, '请求过于频繁，请稍后再试');
    }

    const ticket = toBase64Url(randomBytes(24));
    const nonce = toBase64Url(randomBytes(16));
    const ttlMs = Math.max(60, env.chapterSecureTicketTtlSeconds) * 1000;
    const deviceHash = safeDeviceHash(`${input.deviceId || ''}|${userAgent || ''}`);

    secureSessionStore.set(ticket, {
      ticket,
      userId: user.id,
      chapterPublicId: input.chapterPublicId,
      deviceHash,
      nonce,
      expiresAt: now + ttlMs,
      used: false,
      createdAt: now,
    });

    return {
      ticket,
      nonce,
      expiresAt: new Date(now + ttlMs).toISOString(),
      chapterPublicId: input.chapterPublicId,
    };
  }

  async getActivePayloadMeta(chapterPublicId: string) {
    this.assertSecureEnabled();
    const row = await prisma.chapterSecurePayload.findFirst({
      where: {
        status: 'active',
        chapter: { publicId: chapterPublicId, deletedAt: null },
      },
      orderBy: [{ version: 'desc' }],
    });
    if (!row) throw new HttpError(404, '章节加密包不存在，请先发布');
    return {
      chapterPublicId,
      version: row.version,
      cosKey: row.cosKey,
      iv: row.iv,
      aad: row.aad,
      payloadSize: row.payloadSize,
      contentHash: row.contentHash,
      ciphertextBase64: (await this.storage.getObjectBuffer(row.cosKey)).toString('base64'),
      encryptedAt: row.createdAt.toISOString(),
    };
  }

  async issueDecryptMaterial(
    authorization: string | undefined,
    chapterPublicId: string,
    input: { ticket: string; nonce: string; deviceId?: string },
    userAgent?: string,
  ) {
    this.assertSecureEnabled();
    const user = await this.authService.requireUser(authorization);
    cleanupExpiredSessions();

    const session = secureSessionStore.get(input.ticket);
    if (!session) throw new HttpError(401, '会话票据无效');
    if (session.used) throw new HttpError(401, '会话票据已使用');
    if (session.expiresAt <= Date.now()) throw new HttpError(401, '会话票据已过期');
    if (session.userId !== user.id) throw new HttpError(401, '会话票据与当前用户不匹配');
    if (session.chapterPublicId !== chapterPublicId) throw new HttpError(401, '会话票据与章节不匹配');

    const deviceHash = safeDeviceHash(`${input.deviceId || ''}|${userAgent || ''}`);
    if (!timingSafeEqual(Buffer.from(session.deviceHash), Buffer.from(deviceHash))) {
      throw new HttpError(401, '设备校验失败');
    }
    if (session.nonce !== input.nonce) throw new HttpError(401, '会话随机串不匹配');

    const row = await prisma.chapterSecurePayload.findFirst({
      where: {
        status: 'active',
        chapter: { publicId: chapterPublicId, deletedAt: null },
      },
      orderBy: [{ version: 'desc' }],
    });
    if (!row) throw new HttpError(404, '章节加密包不存在，请先发布');

    const dek = this.unwrapDek(row.wrappedDek);
    session.used = true;

    return {
      chapterPublicId,
      version: row.version,
      keyBase64: dek.toString('base64'),
      ivBase64: row.iv,
      aad: row.aad,
      expiresAt: new Date(Math.min(session.expiresAt, Date.now() + 60_000)).toISOString(),
    };
  }
}
