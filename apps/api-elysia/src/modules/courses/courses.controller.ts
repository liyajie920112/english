import {
  categoryPublicIdSchema,
  createCourseSchema,
  idParamSchema,
  updateCourseSchema,
  type CreateCourseInput,
  type IdParam,
  type UpdateCourseInput,
  z,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { HttpError, parseOrThrow } from '../../lib/http';
import { isPublicId } from '../../lib/public-id';
import { AuthService } from '../auth/auth.service';
import type { CoursesService } from './courses.service';

export function coursesController(service: CoursesService) {
  const authService = new AuthService();
  const publicCourseListQuerySchema = z
    .object({
      page: z.coerce.number().int().positive().optional(),
      pageSize: z.coerce.number().int().positive().max(100).optional(),
      keyword: z.string().trim().max(120).optional(),
      categoryPublicId: categoryPublicIdSchema.optional(),
    })
    .strict();

  return new Elysia({ name: 'courses.controller' })
    .group('/public', (app) =>
      app.get('/courses', ({ query }) =>
        service.findAllPublic(parseOrThrow(publicCourseListQuerySchema, query)),
      ),
    )
    .group('/courses', (app) =>
      app
        .get('/', async ({ headers, query }) => {
          await authService.requireUser(headers.authorization);
          return service.findAllPublic(parseOrThrow(publicCourseListQuerySchema, query));
        })
        .get('/:coursePublicId', async ({ headers, params }) => {
          await authService.requireUser(headers.authorization);
          const coursePublicId = String(params.coursePublicId || '');
          if (!isPublicId('course', coursePublicId)) throw new HttpError(404, '课程不存在');
          return service.findOnePublic(coursePublicId);
        }),
    )
    .use(adminGuard('admin-courses.guard'))
    .group('/admin/courses', (app) =>
      app
        .post('/', ({ body }) => service.create(parseOrThrow<CreateCourseInput>(createCourseSchema, body)))
        .get('/', () => service.findAllAdmin())
        .get('/:id', ({ params }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.findOneAdmin(id);
        })
        .patch('/:id', ({ params, body }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.update(id, parseOrThrow<UpdateCourseInput>(updateCourseSchema, body));
        })
        .delete('/:id', ({ params }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.remove(id);
        }),
    );
}
