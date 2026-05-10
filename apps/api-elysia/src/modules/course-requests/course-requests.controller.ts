import { z } from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { CourseRequestsService } from './course-requests.service';

const authService = new AuthService();
const requiredString = (max: number) => z.string().trim().min(1).max(max);

export const createCourseRequestSchema = z.object({
  courseName: requiredString(100),
  resourceLink: z.string().trim().min(1).url().max(500),
  courseSummary: requiredString(50),
  learningGoals: requiredString(50),
  targetAudience: requiredString(50),
});

export type CreateCourseRequestInput = z.infer<typeof createCourseRequestSchema>;

export function courseRequestsController(service: CourseRequestsService) {
  return new Elysia({ name: 'course-requests.controller' }).group('/course-requests', (app) =>
    app.post('/', async ({ headers, body }) => {
      const user = await authService.requireUser(headers.authorization);
      const payload = parseOrThrow<CreateCourseRequestInput>(createCourseRequestSchema, body);
      return service.submit(user, payload);
    }),
  );
}
