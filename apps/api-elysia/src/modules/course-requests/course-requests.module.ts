import { Elysia } from 'elysia';
import { courseRequestsController } from './course-requests.controller';
import { CourseRequestsService } from './course-requests.service';

export function courseRequestsModule() {
  const service = new CourseRequestsService();
  return new Elysia({ name: 'course-requests.module' }).use(courseRequestsController(service));
}

