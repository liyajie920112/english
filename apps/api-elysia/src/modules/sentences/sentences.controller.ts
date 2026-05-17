import {
  createSentenceSchema,
  idParamSchema,
  sentenceListQuerySchema,
  updateSentenceSchema,
  type CreateSentenceInput,
  type IdParam,
  type SentenceListQuery,
  type UpdateSentenceInput,
  z,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { HttpError, parseOrThrow } from '../../lib/http';
import { isPublicId } from '../../lib/public-id';
import { AuthService } from '../auth/auth.service';
import type { SentencesService } from './sentences.service';

export function sentencesController(service: SentencesService) {
  const authService = new AuthService();
  const publicSentenceListQuerySchema = z.object({ chapterPublicId: z.string().optional() }).strict();
  return new Elysia({ name: 'sentences.controller' })
    .group('/sentences', (app) =>
      app.get('/', async ({ headers, query }) => {
        await authService.requireUser(headers.authorization);
        const parsed = parseOrThrow<{ chapterPublicId?: string }>(publicSentenceListQuerySchema, query);
        if (parsed.chapterPublicId && !isPublicId('chapter', parsed.chapterPublicId)) {
          throw new HttpError(404, '章节不存在');
        }
        return service.findAllPublic(parsed.chapterPublicId);
      }),
    )
    .use(adminGuard('admin-sentences.guard'))
    .group('/admin/sentences', (app) =>
      app
        .post('/', ({ body }) => service.create(parseOrThrow<CreateSentenceInput>(createSentenceSchema, body)))
        .get('/', ({ query }) => {
          const parsed = parseOrThrow<SentenceListQuery>(sentenceListQuerySchema, query);
          return service.findAllAdmin(parsed.chapterId);
        })
        .get('/:id', ({ params }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.findOneAdmin(id);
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
