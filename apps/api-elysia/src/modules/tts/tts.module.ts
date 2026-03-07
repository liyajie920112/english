import { Elysia } from 'elysia';
import { ttsController } from './tts.controller';
import { TtsService } from './tts.service';

export function ttsModule() {
  const service = new TtsService();
  return new Elysia({ name: 'tts.module' }).use(ttsController(service));
}
