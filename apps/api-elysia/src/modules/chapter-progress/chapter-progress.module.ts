import { Elysia } from 'elysia';
import { chapterProgressController } from './chapter-progress.controller';
import { ChapterProgressService } from './chapter-progress.service';

export function chapterProgressModule() {
  const service = new ChapterProgressService();
  return new Elysia({ name: 'chapter-progress.module' }).use(chapterProgressController(service));
}
