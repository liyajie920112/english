import { recordReviewSentenceByPublicIdSchema, type RecordReviewSentenceByPublicIdInput } from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { ReviewBookService } from './review-book.service';

const authService = new AuthService();

export function reviewBookController(service: ReviewBookService) {
  return new Elysia({ name: 'review-book.controller' })
    .get('/me/review-book', async ({ headers }) => {
      const user = await authService.requireUser(headers.authorization);
      return service.findByUser(user.id);
    })
    .post('/me/review-book/record', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<RecordReviewSentenceByPublicIdInput>(recordReviewSentenceByPublicIdSchema, body);
      return service.recordByPublicId(user.id, parsed);
    });
}
