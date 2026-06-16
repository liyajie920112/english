import {
  chapterListQuerySchema,
  createChapterSchema,
  idParamSchema,
  mergeChaptersSchema,
  updateChapterSchema,
  type ChapterListQuery,
  type CreateChapterInput,
  type IdParam,
  type MergeChaptersInput,
  type UpdateChapterInput,
  z,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { HttpError, parseOrThrow } from '../../lib/http';
import { isPublicId } from '../../lib/public-id';
import { AuthService } from '../auth/auth.service';
import type { ChaptersService } from './chapters.service';

export function chaptersController(service: ChaptersService) {
  const authService = new AuthService();
  const publicChapterListQuerySchema = z.object({ coursePublicId: z.string().optional() }).strict();
  return new Elysia({ name: 'chapters.controller' })
    .group('/chapters', (app) =>
      app.get('/', async ({ headers, query }) => {
        await authService.requireUser(headers.authorization);
        const parsed = parseOrThrow<{ coursePublicId?: string }>(publicChapterListQuerySchema, query);
        if (parsed.coursePublicId && !isPublicId('course', parsed.coursePublicId)) {
          throw new HttpError(404, '课程不存在');
        }
        return service.findAllPublic(parsed.coursePublicId);
      }),
    )
    .use(adminGuard('admin-chapters.guard'))
    .group('/admin/chapters', (app) =>
      app
        .post('/', ({ body }) => service.create(parseOrThrow<CreateChapterInput>(createChapterSchema, body)))
        .get('/', ({ query }) => {
          const parsed = parseOrThrow<ChapterListQuery>(chapterListQuerySchema, query);
          return service.findAllAdmin(parsed.courseId);
        })
        .post('/merge', ({ body }) => service.merge(parseOrThrow<MergeChaptersInput>(mergeChaptersSchema, body)))
        .get('/:id', ({ params }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.findOneAdmin(id);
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
