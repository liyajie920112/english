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
      .get('/', async ({ query, headers, set }) => {
        const user = await authService.requireUser(headers.authorization);
        const parsed = parseOrThrow<TtsQuery>(ttsQuerySchema, query);
        service.assertCanSpeak(user.id);
        const pronunciation = ((user.settings as { pronunciation?: { ttsVoice?: string } } | undefined)?.pronunciation) || {};
        const { url, cacheStatus } = await service.fetchAudioUrl({
          text: parsed.text,
          voice: parsed.voice || pronunciation.ttsVoice || 'us_female',
          accent: parsed.accent,
        });
        set.headers['X-TTS-Cache-Status'] = cacheStatus;
        return { url };
      }),
  );
}
