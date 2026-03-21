import { Elysia } from 'elysia';
import { studioController } from './studio.controller';
import { StudioService } from './studio.service';

export function studioModule() {
  const service = new StudioService();
  return new Elysia({ name: 'studio.module' }).use(studioController(service));
}
