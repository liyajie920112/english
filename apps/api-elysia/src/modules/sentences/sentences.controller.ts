import {
  createSentenceSchema,
  idParamSchema,
  sentenceListQuerySchema,
  updateSentenceSchema,
  type CreateSentenceInput,
  type IdParam,
  type SentenceListQuery,
  type UpdateSentenceInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import type { SentencesService } from './sentences.service';

export function sentencesController(service: SentencesService) {
  return new Elysia({ name: 'sentences.controller' }).use(adminGuard('sentences.guard')).group('/sentences', (app) =>
    app
      .post('/', ({ body }) => service.create(parseOrThrow<CreateSentenceInput>(createSentenceSchema, body)))
      .get('/', ({ query }) => {
        const parsed = parseOrThrow<SentenceListQuery>(sentenceListQuerySchema, query);
        return service.findAll(parsed.chapterId);
      })
      .get('/:id', ({ params }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.findOne(id);
      })
      .patch('/:id', ({ params, body }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.update(id, parseOrThrow<UpdateSentenceInput>(updateSentenceSchema, body));
      })
      .delete('/:id', ({ params }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.remove(id);
      }),
  );
}
