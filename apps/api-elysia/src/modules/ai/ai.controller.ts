import { idParamSchema, type IdParam } from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import type { AiService } from './ai.service';
import {
  batchGenerateWordMetaBodySchema,
  batchSplitLearningUnitsBodySchema,
  generateBySentenceBodySchema,
  generateCourseCoverBodySchema,
  generateWordMetaBodySchema,
  prewarmChapterTtsBodySchema,
  regenerateWordMetaByWordBodySchema,
  ttsVoicesQuerySchema,
} from './ai.service';

export function aiController(service: AiService) {
  return new Elysia({ name: 'ai.controller' }).use(adminGuard('ai.guard')).group('/ai', (app) =>
    app
      .get('/tts/providers', () => service.listTtsProviders())
      .get('/tts/voices', ({ query }) => {
        const parsed = parseOrThrow(ttsVoicesQuerySchema, query);
        return service.listTtsVoices(parsed);
      })
      .post('/word-meta', ({ body }) => {
        const parsed = parseOrThrow(generateWordMetaBodySchema, body);
        return service.generateWordMeta(parsed.englishText);
      })
      .post('/word-meta-by-word', ({ body }) => {
        const parsed = parseOrThrow(regenerateWordMetaByWordBodySchema, body);
        return service.regenerateWordMetaByWord(parsed.word);
      })
      .post('/word-meta/batch', ({ body }) => {
        const parsed = parseOrThrow(batchGenerateWordMetaBodySchema, body);
        return service.generateWordMetaBatch(parsed.items);
      })
      .post('/tts/prewarm', ({ body }) => {
        const parsed = parseOrThrow(prewarmChapterTtsBodySchema, body);
        return service.prewarmChapterTts(parsed);
      })
      .post('/learning-units/batch-split', ({ body }) => {
        const parsed = parseOrThrow(batchSplitLearningUnitsBodySchema, body);
        return service.batchSplitLearningUnits(parsed.englishTexts, parsed.scheme);
      })
      .post('/sentences/:id/word-meta', ({ params, body }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        const parsed = parseOrThrow(generateBySentenceBodySchema, body);
        return service.generateWordMetaForSentence(id, parsed.save ?? true);
      })
      .post('/course-cover', ({ body }) => {
        const parsed = parseOrThrow(generateCourseCoverBodySchema, body);
        return service.generateCourseCover(parsed);
      }),
  );
}
