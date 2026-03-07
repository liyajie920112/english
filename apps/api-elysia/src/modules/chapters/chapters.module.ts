import { Elysia } from 'elysia';
import { chaptersController } from './chapters.controller';
import { ChaptersService } from './chapters.service';

export function chaptersModule() {
  const service = new ChaptersService();
  return new Elysia({ name: 'chapters.module' }).use(chaptersController(service));
}
