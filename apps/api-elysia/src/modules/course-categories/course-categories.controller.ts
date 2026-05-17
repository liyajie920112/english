import {
  createCourseCategorySchema,
  idParamSchema,
  updateCourseCategorySchema,
  type CreateCourseCategoryInput,
  type IdParam,
  type UpdateCourseCategoryInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { CourseCategoriesService } from './course-categories.service';

export function courseCategoriesController(service: CourseCategoriesService) {
  const authService = new AuthService();
  return new Elysia({ name: 'course-categories.controller' })
    .group('/course-categories', (app) =>
      app.get('/public-tree', async ({ headers }) => {
        await authService.requireUser(headers.authorization);
        return service.findPublicTree();
      }),
    )
    .use(adminGuard('course-categories.guard'))
    .group('/course-categories', (app) =>
      app
        .post('/', ({ body }) => service.create(parseOrThrow<CreateCourseCategoryInput>(createCourseCategorySchema, body)))
        .get('/', () => service.findAll())
        .get('/tree', () => service.findTree())
        .patch('/:id', ({ params, body }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.update(id, parseOrThrow<UpdateCourseCategoryInput>(updateCourseCategorySchema, body));
        })
        .delete('/:id', ({ params }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.remove(id);
        }),
    );
}
