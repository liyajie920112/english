import {
  createCourseSchema,
  idParamSchema,
  updateCourseSchema,
  type CreateCourseInput,
  type IdParam,
  type UpdateCourseInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import type { CoursesService } from './courses.service';

export function coursesController(service: CoursesService) {
  return new Elysia({ name: 'courses.controller' }).use(adminGuard('courses.guard')).group('/courses', (app) =>
    app
      .post('/', ({ body }) => service.create(parseOrThrow<CreateCourseInput>(createCourseSchema, body)))
      .get('/', () => service.findAll())
      .get('/:id', ({ params }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.findOne(id);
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
