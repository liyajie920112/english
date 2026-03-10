import { Elysia } from 'elysia';
import { reviewBookController } from './review-book.controller';
import { ReviewBookService } from './review-book.service';

export function reviewBookModule() {
  const service = new ReviewBookService();
  return new Elysia({ name: 'review-book.module' }).use(reviewBookController(service));
}
