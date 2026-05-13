import { Elysia } from 'elysia';
import { courseImportController } from './course-import.controller';
import { CourseImportService } from './course-import.service';

export function courseImportModule() {
  const service = new CourseImportService();
  return new Elysia({ name: 'course-import.module' }).use(courseImportController(service));
}
