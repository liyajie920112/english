import { ttsQuerySchema, type TtsQuery } from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { TtsService } from './tts.service';

export function ttsController(service: TtsService) {
  const authService = new AuthService();
  return new Elysia({ name: 'tts.controller' }).group('/tts', (app) =>
    app
      .get('/voices', async ({ headers, query }) => {
        await authService.requireUser(headers.authorization);
        const accent = query.accent === 'us' || query.accent === 'uk' ? query.accent : undefined;
        return service.listVoices(accent);
      })
      .get('/', async ({ query, headers }) => {
        const user = await authService.requireUser(headers.authorization);
        const parsed = parseOrThrow<TtsQuery>(ttsQuerySchema, query);
        service.assertCanSpeak(user.id);
        const { buffer, contentType, cacheStatus } = await service.fetchAudio({
          text: parsed.text,
          voice: user.ttsVoice,
          rate: user.ttsRate,
          volume: user.ttsVolume,
        });
        return new Response(new Uint8Array(buffer), {
          headers: {
            'content-type': contentType,
            'content-disposition': 'inline; filename="tts.mp3"',
            'cache-control': 'private, max-age=300',
            'x-tts-cache': cacheStatus,
          },
        });
      }),
  );
}
