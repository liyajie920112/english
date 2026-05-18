import {
  coursePublicIdSchema,
  completeChapterPracticeByPublicIdSchema,
  type CompleteChapterPracticeByPublicIdInput,
  resetChapterPracticeByPublicIdSchema,
  type ResetChapterPracticeByPublicIdInput,
  touchChapterPracticeByPublicIdSchema,
  type TouchChapterPracticeByPublicIdInput,
  z,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { ChapterProgressService } from './chapter-progress.service';

const authService = new AuthService();

export function chapterProgressController(service: ChapterProgressService) {
  const publicChapterProgressQuerySchema = z.object({ coursePublicId: coursePublicIdSchema.optional() }).strict();
  return new Elysia({ name: 'chapter-progress.controller' })
    .get('/me/practice-quota', async ({ headers }) => {
      const user = await authService.requireUser(headers.authorization);
      return service.getDailyQuotaStatus(user.id);
    })
    .get('/me/chapter-progress', async ({ headers, query }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<{ coursePublicId?: string }>(publicChapterProgressQuerySchema, query);
      return service.findByUserPublic(user.id, parsed);
    })
    .post('/me/chapter-progress/complete', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<CompleteChapterPracticeByPublicIdInput>(completeChapterPracticeByPublicIdSchema, body);
      return service.completeByPublicId(user.id, parsed);
    })
    .post('/me/chapter-progress/touch', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<TouchChapterPracticeByPublicIdInput>(touchChapterPracticeByPublicIdSchema, body);
      return service.touchByPublicId(user.id, parsed);
    })
    .post('/me/chapter-progress/reset', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<ResetChapterPracticeByPublicIdInput>(resetChapterPracticeByPublicIdSchema, body);
      return service.resetByPublicId(user.id, parsed);
    });
}
