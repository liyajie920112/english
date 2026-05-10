import { Elysia } from 'elysia';
import { sentenceFeedbackController } from './sentence-feedback.controller';
import { SentenceFeedbackService } from './sentence-feedback.service';

export function sentenceFeedbackModule() {
  const service = new SentenceFeedbackService();
  return new Elysia({ name: 'sentence-feedback.module' }).use(sentenceFeedbackController(service));
}

