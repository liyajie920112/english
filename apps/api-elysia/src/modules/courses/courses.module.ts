import { Elysia } from 'elysia';
import { coursesController } from './courses.controller';
import { CoursesService } from './courses.service';

export function coursesModule() {
  const service = new CoursesService();
  return new Elysia({ name: 'courses.module' }).use(coursesController(service));
}
