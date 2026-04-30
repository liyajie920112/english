import {
  createLearnedCourseByPublicIdSchema,
  createLearnedCourseSchema,
  courseIdParamSchema,
  coursePublicIdParamSchema,
  type CoursePublicIdParam,
  type CreateLearnedCourseByPublicIdInput,
  type CreateLearnedCourseInput,
  type CourseIdParam,
  type IdParam,
  idParamSchema,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { LearnedCoursesService } from './learned-courses.service';

const authService = new AuthService();

export function learnedCoursesController(service: LearnedCoursesService) {
  return new Elysia({ name: 'learned-courses.controller' })
    .get('/users/:id/learned-courses', ({ params }) => {
      const { id } = parseOrThrow<IdParam>(idParamSchema, params);
      return service.findByUser(id);
    })
    .post('/users/:id/learned-courses', ({ params, body }) => {
      const { id } = parseOrThrow<IdParam>(idParamSchema, params);
      const { courseId } = parseOrThrow<CreateLearnedCourseInput>(createLearnedCourseSchema, body);
      return service.add(id, courseId);
    })
    .delete('/users/:id/learned-courses/:courseId', ({ params }) => {
      const { id, courseId } = parseOrThrow<IdParam & CourseIdParam>(idParamSchema.and(courseIdParamSchema), params);
      return service.remove(id, courseId);
    })
    .get('/me/learned-courses', async ({ headers }) => {
      const user = await authService.requireUser(headers.authorization);
      return service.findByUser(user.id);
    })
    .get('/me/learned-courses/overview', async ({ headers }) => {
      const user = await authService.requireUser(headers.authorization);
      return service.findOverviewByUser(user.id);
    })
    .post('/me/learned-courses', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const { coursePublicId } = parseOrThrow<CreateLearnedCourseByPublicIdInput>(createLearnedCourseByPublicIdSchema, body);
      return service.addByPublicId(user.id, coursePublicId);
    })
    .delete('/me/learned-courses/:coursePublicId', async ({ headers, params }) => {
      const user = await authService.requireUser(headers.authorization);
      const { coursePublicId } = parseOrThrow<CoursePublicIdParam>(coursePublicIdParamSchema, params);
      return service.removeByPublicId(user.id, coursePublicId);
    });
}
