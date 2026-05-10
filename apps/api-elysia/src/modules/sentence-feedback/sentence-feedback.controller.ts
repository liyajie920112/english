import { z } from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { SentenceFeedbackService } from './sentence-feedback.service';

const authService = new AuthService();
const requiredString = (max: number) => z.string().trim().min(1).max(max);
const practiceModeSchema = z.enum(['translate', 'dictation', 'listening', 'puzzle']);

export const createSentenceFeedbackSchema = z.object({
  coursePublicId: requiredString(64),
  chapterPublicId: requiredString(64),
  sentencePublicId: requiredString(64),
  sentenceEnglish: requiredString(2000),
  sentenceChinese: z.string().trim().max(2000),
  practiceMode: practiceModeSchema,
  message: requiredString(120),
});

export type CreateSentenceFeedbackInput = z.infer<typeof createSentenceFeedbackSchema>;

export function sentenceFeedbackController(service: SentenceFeedbackService) {
  return new Elysia({ name: 'sentence-feedback.controller' }).group('/sentence-feedback', (app) =>
    app.post('/', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const payload = parseOrThrow<CreateSentenceFeedbackInput>(createSentenceFeedbackSchema, body);
      return service.submit(user, payload);
    }),
  );
}
