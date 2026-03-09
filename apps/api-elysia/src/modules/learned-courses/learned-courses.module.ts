import { Elysia } from 'elysia';
import { learnedCoursesController } from './learned-courses.controller';
import { LearnedCoursesService } from './learned-courses.service';

export function learnedCoursesModule() {
  const service = new LearnedCoursesService();
  return new Elysia({ name: 'learned-courses.module' }).use(learnedCoursesController(service));
}
