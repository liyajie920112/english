import {
  chapterProgressQuerySchema,
  completeChapterPracticeSchema,
  type ChapterProgressQuery,
  type CompleteChapterPracticeInput,
  resetChapterPracticeSchema,
  type ResetChapterPracticeInput,
  touchChapterPracticeSchema,
  type TouchChapterPracticeInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { ChapterProgressService } from './chapter-progress.service';

const authService = new AuthService();

export function chapterProgressController(service: ChapterProgressService) {
  return new Elysia({ name: 'chapter-progress.controller' })
    .get('/me/chapter-progress', async ({ headers, query }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<ChapterProgressQuery>(chapterProgressQuerySchema, query);
      return service.findByUser(user.id, parsed);
    })
    .post('/me/chapter-progress/complete', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<CompleteChapterPracticeInput>(completeChapterPracticeSchema, body);
      return service.complete(user.id, parsed);
    })
    .post('/me/chapter-progress/touch', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<TouchChapterPracticeInput>(touchChapterPracticeSchema, body);
      return service.touch(user.id, parsed);
    })
    .post('/me/chapter-progress/reset', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<ResetChapterPracticeInput>(resetChapterPracticeSchema, body);
      return service.reset(user.id, parsed);
    });
}
