import { Elysia } from 'elysia';
import { courseCategoriesController } from './course-categories.controller';
import { CourseCategoriesService } from './course-categories.service';

export function courseCategoriesModule() {
  const service = new CourseCategoriesService();
  return new Elysia({ name: 'course-categories.module' }).use(courseCategoriesController(service));
}
