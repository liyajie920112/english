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
  z,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { requireAdmin } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { LearnedCoursesService } from './learned-courses.service';

const authService = new AuthService();

export function learnedCoursesController(service: LearnedCoursesService) {
  const learnedCourseOverviewQuerySchema = z
    .object({
      page: z.coerce.number().int().positive().optional(),
      pageSize: z.coerce.number().int().positive().max(100).optional(),
    })
    .strict();

  return new Elysia({ name: 'learned-courses.controller' })
    .get('/users/:id/learned-courses', async ({ headers, params }) => {
      await requireAdmin(headers.authorization);
      const { id } = parseOrThrow<IdParam>(idParamSchema, params);
      return service.findByUser(id);
    })
    .post('/users/:id/learned-courses', async ({ headers, params, body }) => {
      await requireAdmin(headers.authorization);
      const { id } = parseOrThrow<IdParam>(idParamSchema, params);
      const { courseId } = parseOrThrow<CreateLearnedCourseInput>(createLearnedCourseSchema, body);
      return service.add(id, courseId);
    })
    .delete('/users/:id/learned-courses/:courseId', async ({ headers, params }) => {
      await requireAdmin(headers.authorization);
      const { id, courseId } = parseOrThrow<IdParam & CourseIdParam>(idParamSchema.and(courseIdParamSchema), params);
      return service.remove(id, courseId);
    })
    .get('/me/learned-courses', async ({ headers }) => {
      const user = await authService.requireUser(headers.authorization);
      return service.findByUser(user.id);
    })
    .get('/me/learned-courses/overview', async ({ headers, query }) => {
      const user = await authService.requireUser(headers.authorization);
      const parsed = parseOrThrow<{ page?: number; pageSize?: number }>(learnedCourseOverviewQuerySchema, query);
      return service.findOverviewByUser(user.id, parsed);
    })
    .get('/me/learned-courses/stats', async ({ headers }) => {
      const user = await authService.requireUser(headers.authorization);
      return service.getLearningStats(user.id);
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
