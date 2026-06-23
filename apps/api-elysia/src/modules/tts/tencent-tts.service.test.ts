import test from 'node:test';
import assert from 'node:assert/strict';
import { ttsQuerySchema } from '@english/schemas';

import {
  buildTencentTtsCacheKey,
  parseTencentTtsVoices,
  TencentTtsService,
} from './tencent-tts.service';

test('tts query accepts Tencent provider with embedded voice id', () => {
  const parsed = ttsQuerySchema.safeParse({
    text: 'Hello.',
    provider: 't_501008',
  });

  assert.equal(parsed.success, true);
});

test('parseTencentTtsVoices normalizes configured voice options', () => {
  assert.deepEqual(
    parseTencentTtsVoices('[{"value":"101001","label":"英文女声"},{"value":101002,"label":"英文男声"}]'),
    [
      { value: '101001', label: '英文女声' },
      { value: '101002', label: '英文男声' },
    ],
  );
});

test('buildTencentTtsCacheKey uses the unified Tencent voice path', () => {
  const key = buildTencentTtsCacheKey('Hello there.', '101001');
  assert.match(key, /^tts\/v1\/t\/101001\/[a-f0-9]{64}\.mp3$/);
});

test('resolveVoice uses the first configured voice by default', () => {
  const service = new TencentTtsService({
    secretId: 'secret-id',
    secretKey: 'secret-key',
    voices: [
      { value: '101001', label: '英文女声' },
      { value: '101002', label: '英文男声' },
    ],
  });

  assert.equal(service.resolveVoice(), '101001');
  assert.equal(service.resolveVoice('101002'), '101002');
});

test('fetchAudioUrl synthesizes English mp3 and uploads it to COS', async () => {
  const uploads: Array<{ key: string; body: Buffer; contentType: string }> = [];
  const requests: Array<Record<string, unknown>> = [];
  const service = new TencentTtsService({
    secretId: 'secret-id',
    secretKey: 'secret-key',
    region: 'ap-beijing',
    voices: [{ value: '101001', label: '英文女声' }],
    storageService: {
      isConfigured: () => true,
      headObject: async () => false,
      putObject: async (key, body, contentType) => {
        uploads.push({ key, body, contentType: contentType || '' });
      },
      getPublicObjectUrl: (key) => `https://cos.example.com/${key}`,
    },
    synthesize: async (request) => {
      requests.push(request);
      return { Audio: Buffer.from('tencent-audio').toString('base64') };
    },
  });

  const result = await service.fetchAudioUrl({
    text: 'Hello there.',
    voice: '101001',
    speed: -1.5,
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0]?.VoiceType, 101001);
  assert.equal(requests[0]?.PrimaryLanguage, 2);
  assert.equal(requests[0]?.Speed, -1.5);
  assert.equal(requests[0]?.Codec, 'mp3');
  assert.equal(requests[0]?.SampleRate, 16000);
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0]?.contentType, 'audio/mpeg');
  assert.deepEqual(uploads[0]?.body, Buffer.from('tencent-audio'));
  assert.equal(result.cacheStatus, 'MISS');
  assert.match(result.url, /^https:\/\/cos\.example\.com\/tts\/v1\/t\/101001\/[a-f0-9]{64}\.mp3$/);
});

test('fetchAudioUrl rejects voices outside configured allowlist', async () => {
  const service = new TencentTtsService({
    secretId: 'secret-id',
    secretKey: 'secret-key',
    region: 'ap-beijing',
    voices: [{ value: '101001', label: '英文女声' }],
    storageService: {
      isConfigured: () => true,
      headObject: async () => false,
      putObject: async () => undefined,
      getPublicObjectUrl: () => '',
    },
    synthesize: async () => ({ Audio: '' }),
  });

  await assert.rejects(
    () => service.fetchAudioUrl({ text: 'Hello.', voice: '999999' }),
    /不在允许列表/,
  );
});
