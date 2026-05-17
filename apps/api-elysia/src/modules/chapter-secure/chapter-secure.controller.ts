import { z } from '@english/schemas';
import { Elysia } from 'elysia';
import { HttpError, parseOrThrow } from '../../lib/http';
import { isPublicId } from '../../lib/public-id';
import { adminGuard } from '../../lib/admin-auth';
import { AuthService } from '../auth/auth.service';
import type { ChapterSecureService } from './chapter-secure.service';

const secureSessionBodySchema = z
  .object({
    chapterPublicId: z.string().trim(),
    deviceId: z.string().trim().max(120).optional(),
  })
  .strict();

const decryptKeyBodySchema = z
  .object({
    ticket: z.string().trim().min(1),
    nonce: z.string().trim().min(1),
    deviceId: z.string().trim().max(120).optional(),
  })
  .strict();

export function chapterSecureController(service: ChapterSecureService) {
  const authService = new AuthService();
  return new Elysia({ name: 'chapter-secure.controller' })
    .post('/me/chapter-secure-session', ({ headers, body, request }) => {
      const parsed = parseOrThrow(secureSessionBodySchema, body);
      if (!isPublicId('chapter', parsed.chapterPublicId)) {
        throw new HttpError(400, '章节标识格式不正确');
      }
      return service.createSecureSession(headers.authorization, parsed, request.headers.get('user-agent') || undefined);
    })
    .get('/chapters/:chapterPublicId/secure-payload', async ({ headers, params }) => {
      await authService.requireUser(headers.authorization);
      const chapterPublicId = String(params.chapterPublicId || '');
      if (!isPublicId('chapter', chapterPublicId)) throw new HttpError(404, '章节不存在');
      return service.getActivePayloadMeta(chapterPublicId);
    })
    .post('/chapters/:chapterPublicId/secure-key', ({ headers, params, body, request }) => {
      const chapterPublicId = String(params.chapterPublicId || '');
      if (!isPublicId('chapter', chapterPublicId)) throw new HttpError(404, '章节不存在');
      const parsed = parseOrThrow(decryptKeyBodySchema, body);
      return service.issueDecryptMaterial(headers.authorization, chapterPublicId, parsed, request.headers.get('user-agent') || undefined);
    })
    .use(adminGuard('admin-chapter-secure.guard'))
    .post('/admin/chapters/:chapterPublicId/secure-publish', ({ headers, params }) => {
      const chapterPublicId = String(params.chapterPublicId || '');
      if (!isPublicId('chapter', chapterPublicId)) throw new HttpError(404, '章节不存在');
      return service.publishChapterPayload(headers.authorization, chapterPublicId);
    });
}
