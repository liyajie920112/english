import { Elysia } from 'elysia';
import { chapterSecureController } from './chapter-secure.controller';
import { ChapterSecureService } from './chapter-secure.service';

export function chapterSecureModule() {
  const service = new ChapterSecureService();
  return new Elysia({ name: 'chapter-secure.module' }).use(chapterSecureController(service));
}
