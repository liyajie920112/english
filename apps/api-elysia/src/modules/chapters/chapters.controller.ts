import {
  chapterListQuerySchema,
  createChapterSchema,
  idParamSchema,
  updateChapterSchema,
  type ChapterListQuery,
  type CreateChapterInput,
  type IdParam,
  type UpdateChapterInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import type { ChaptersService } from './chapters.service';

export function chaptersController(service: ChaptersService) {
  return new Elysia({ name: 'chapters.controller' }).use(adminGuard('chapters.guard')).group('/chapters', (app) =>
    app
      .post('/', ({ body }) => service.create(parseOrThrow<CreateChapterInput>(createChapterSchema, body)))
      .get('/', ({ query }) => {
        const parsed = parseOrThrow<ChapterListQuery>(chapterListQuerySchema, query);
        return service.findAll(parsed.courseId);
      })
      .get('/:id', ({ params }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.findOne(id);
      })
      .patch('/:id', ({ params, body }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.update(id, parseOrThrow<UpdateChapterInput>(updateChapterSchema, body));
      })
      .delete('/:id', ({ params }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.remove(id);
      }),
  );
}
