import { Elysia } from 'elysia';
import { sentencesController } from './sentences.controller';
import { SentencesService } from './sentences.service';

export function sentencesModule() {
  const service = new SentencesService();
  return new Elysia({ name: 'sentences.module' }).use(sentencesController(service));
}
