import { ttsQuerySchema, type TtsQuery } from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import type { TtsService } from './tts.service';

export function ttsController(service: TtsService) {
  return new Elysia({ name: 'tts.controller' }).group('/tts', (app) =>
    app.get('/', async ({ query }) => {
      const parsed = parseOrThrow<TtsQuery>(ttsQuerySchema, query);
      const { buffer, contentType } = await service.fetchAudio(parsed.text);
      return new Response(buffer, {
        headers: {
          'content-type': contentType,
          'content-disposition': 'inline; filename="tts.mp3"',
        },
      });
    }),
  );
}
