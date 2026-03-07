import { Elysia } from 'elysia';
import { aiController } from './ai.controller';
import { AiService } from './ai.service';

export function aiModule() {
  const service = new AiService();
  return new Elysia({ name: 'ai.module' }).use(aiController(service));
}
