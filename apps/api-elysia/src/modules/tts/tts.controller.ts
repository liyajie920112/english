import { ttsQuerySchema, type TtsQuery } from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import { TencentTtsService } from './tencent-tts.service';
import type { TtsService } from './tts.service';

export function ttsController(service: TtsService) {
  const authService = new AuthService();
  const tencentTtsService = new TencentTtsService();
  return new Elysia({ name: 'tts.controller' }).group('/tts', (app) =>
    app
      .get('/voices', async ({ headers, query }) => {
        await authService.requireUser(headers.authorization);
        if (query.provider === 'tencent') {
          return tencentTtsService.listVoices();
        }
        const accent = query.accent === 'us' || query.accent === 'uk' ? query.accent : undefined;
        return service.listVoices(accent);
      })
      .get('/', async ({ query, headers, set }) => {
        const user = await authService.requireUser(headers.authorization);
        const parsed = parseOrThrow<TtsQuery>(ttsQuerySchema, query);
        service.assertCanSpeak(user.id);
        const pronunciation = ((user.settings as { pronunciation?: { ttsVoice?: string } } | undefined)?.pronunciation) || {};
        const tencentVoice = /^t_(\d+)$/.exec(parsed.provider || '')?.[1];
        if (tencentVoice) {
          const voice = tencentTtsService.resolveVoice(tencentVoice);
          const { url, cacheStatus } = await tencentTtsService.fetchAudioUrl({
            text: parsed.text,
            voice,
            speed: 0,
          });
          set.headers['X-TTS-Cache-Status'] = cacheStatus;
          return { url };
        }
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
