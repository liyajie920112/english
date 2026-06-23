import {
  addReviewFavoriteSentenceSchema,
  addReviewFavoriteWordSchema,
  clearReviewBookSchema,
  recordReviewSentenceByPublicIdSchema,
  recordReviewWordSchema,
  reviewBookLibraryQuerySchema,
  reviewBookTodayQuerySchema,
  submitReviewPracticeSchema,
  submitReviewItemSchema,
  syncReviewPracticeTimeSchema,
  type AddReviewFavoriteSentenceInput,
  type AddReviewFavoriteWordInput,
  type ClearReviewBookInput,
  type RecordReviewSentenceByPublicIdInput,
  type RecordReviewWordInput,
  type ReviewBookLibraryQuery,
  type ReviewBookTodayQuery,
  type SubmitReviewPracticeInput,
  type SubmitReviewItemInput,
  type SyncReviewPracticeTimeInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import { HttpError } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { ReviewBookService } from './review-book.service';

const authService = new AuthService();

export function reviewBookController(service: ReviewBookService) {
  return new Elysia({ name: 'review-book.controller' })
    .get('/me/review-book', async ({ headers, query }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<ReviewBookLibraryQuery>(reviewBookLibraryQuerySchema, query);
      return service.findByUser(user.id, parsed);
    })
    .post('/me/review-book/record', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<RecordReviewSentenceByPublicIdInput>(recordReviewSentenceByPublicIdSchema, body);
      return service.recordByPublicId(user.id, parsed);
    })
    .post('/me/review-book/record-word', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<RecordReviewWordInput>(recordReviewWordSchema, body);
      return service.recordWord(user.id, parsed);
    })
    .get('/me/review-book/today', async ({ headers, query }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<ReviewBookTodayQuery>(reviewBookTodayQuerySchema, query);
      return service.getToday(user.id, parsed);
    })
    .get('/me/review-book/practice', async ({ headers }) => {
      const user = await authService.requireUser(headers.authorization);
      return service.getPractice(user.id);
    })
    .post('/me/review-book/practice/submit', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<SubmitReviewPracticeInput>(submitReviewPracticeSchema, body);
      return service.submitPractice(user.id, parsed);
    })
    .post('/me/review-book/practice/time', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<SyncReviewPracticeTimeInput>(syncReviewPracticeTimeSchema, body);
      return service.syncPracticeTime(user.id, parsed);
    })
    .post('/me/review-book/submit', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<SubmitReviewItemInput>(submitReviewItemSchema, body);
      return service.submit(user.id, parsed);
    })
    .post('/me/review-book/favorites/sentence', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<AddReviewFavoriteSentenceInput>(addReviewFavoriteSentenceSchema, body);
      return service.addFavoriteSentence(user.id, parsed);
    })
    .post('/me/review-book/favorites/word', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<AddReviewFavoriteWordInput>(addReviewFavoriteWordSchema, body);
      return service.addFavoriteWord(user.id, parsed);
    })
    .delete('/me/review-book/items/:id', async ({ headers, params }) => {
      const user = await authService.requireUser(headers.authorization);
      const id = Number(params.id);
      if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '复习项ID无效');
      return service.archive(user.id, id);
    })
    .post('/me/review-book/clear', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<ClearReviewBookInput>(clearReviewBookSchema, body);
      return service.clearByFilter(user.id, parsed);
    })
    .use(adminGuard('review-book.guard'))
    .get('/admin/review-book/items', ({ query }) => {
      const userIdRaw = query.userId !== undefined ? Number(query.userId) : undefined;
      const status = typeof query.status === 'string' && (query.status === 'active' || query.status === 'archived') ? query.status : undefined;
      if (query.userId !== undefined && (userIdRaw === undefined || !Number.isInteger(userIdRaw) || userIdRaw <= 0)) {
        throw new HttpError(400, '用户ID无效');
      }
      const userId = userIdRaw;
      return service.listAdminItems({ userId, status });
    });
}
