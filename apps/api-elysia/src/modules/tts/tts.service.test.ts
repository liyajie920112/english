import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTtsCacheKey,
  InMemoryTtsRateLimiter,
  normalizeTtsRequest,
  type RawTtsRequest,
  TtsService,
} from './tts.service';

test('normalizeTtsRequest applies default US voice and neutral prosody', () => {
  const result = normalizeTtsRequest({
    text: 'Hello there.',
  });

  assert.equal(result.voice, 'en-US-JennyNeural');
  assert.equal(result.voiceCode, 'us_female');
  assert.equal(result.accent, 'us');
  assert.equal(result.rate, '+0%');
  assert.equal(result.volume, '+0%');
  assert.equal(result.pitch, '+0Hz');
});

test('normalizeTtsRequest maps UK accent and custom prosody values', () => {
  const result = normalizeTtsRequest({
    text: 'Good morning.',
    accent: 'uk',
    volume: 70,
    rate: 1.2,
    pitch: -25,
  } satisfies RawTtsRequest);

  assert.equal(result.voice, 'en-GB-SoniaNeural');
  assert.equal(result.voiceCode, 'uk_female');
  assert.equal(result.accent, 'uk');
  assert.equal(result.volume, '-30%');
  assert.equal(result.rate, '+20%');
  assert.equal(result.pitch, '-25Hz');
});

test('normalizeTtsRequest keeps explicit voice over accent defaults', () => {
  const result = normalizeTtsRequest({
    text: 'I am Mike.',
    accent: 'uk',
    voice: 'en-US-GuyNeural',
  });

  assert.equal(result.voice, 'en-US-GuyNeural');
  assert.equal(result.voiceCode, 'us_male');
});

test('buildTtsCacheKey uses stable normalized path segments', () => {
  const normalized = normalizeTtsRequest({
    text: 'Hello! Nice to meet you.',
    voice: 'en-US-JennyNeural',
    rate: 1.2,
    volume: 80,
    pitch: -5,
  });

  const key = buildTtsCacheKey(normalized);

  assert.match(key, /^tts\/v1\/us_female\/[a-f0-9]{64}\.mp3$/);
});

test('buildTtsCacheKey ignores case, surrounding whitespace, and trailing punctuation', () => {
  const base = buildTtsCacheKey(
    normalizeTtsRequest({
      text: 'Hello! Nice to meet you',
      voice: 'en-US-JennyNeural',
      rate: 1,
      volume: 100,
      pitch: 0,
    }),
  );

  const variant = buildTtsCacheKey(
    normalizeTtsRequest({
      text: '  hello! nice to meet you.  ',
      voice: 'en-US-JennyNeural',
      rate: 1,
      volume: 100,
      pitch: 0,
    }),
  );

  assert.equal(base, variant);
});

test('fetchAudio returns cached COS object when cache is hit', async () => {
  const cached = Buffer.from('cached-audio');
  const service = new TtsService({
    storageService: {
      isConfigured: () => true,
      headObject: async () => true,
      getObjectBuffer: async () => cached,
      getPublicObjectUrl: () => 'https://example.com/audio.mp3',
      putObject: async () => {
        throw new Error('should not upload when cache hits');
      },
    },
    generateAudioBuffer: async () => {
      throw new Error('should not generate when cache hits');
    },
  });

  const result = await service.fetchAudio({ text: 'Hello there.' });

  assert.equal(result.cacheStatus, 'HIT');
  assert.equal(result.contentType, 'audio/mpeg');
  assert.deepEqual(result.buffer, cached);
});

test('fetchAudio generates and uploads audio when cache misses', async () => {
  const generated = Buffer.from('generated-audio');
  const uploads: Array<{ key: string; body: Buffer; contentType: string }> = [];
  const service = new TtsService({
    storageService: {
      isConfigured: () => true,
      headObject: async () => false,
      getObjectBuffer: async () => {
        throw new Error('should not read cache on miss');
      },
      getPublicObjectUrl: () => 'https://example.com/audio.mp3',
      putObject: async (key, body, contentType) => {
        uploads.push({ key, body, contentType: contentType ?? 'application/octet-stream' });
      },
    },
    generateAudioBuffer: async () => generated,
  });

  const result = await service.fetchAudio({
    text: 'Hello there.',
    accent: 'uk',
    volume: 80,
    rate: 1.1,
    pitch: 5,
  });

  assert.equal(result.cacheStatus, 'MISS');
  assert.deepEqual(result.buffer, generated);
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0]?.contentType, 'audio/mpeg');
  assert.deepEqual(uploads[0]?.body, generated);
  assert.equal(uploads[0]?.key, result.cacheKey);
});

test('fetchAudioUrl returns public COS URL when cache is hit', async () => {
  const service = new TtsService({
    storageService: {
      isConfigured: () => true,
      headObject: async () => true,
      getObjectBuffer: async () => Buffer.from('unused'),
      getPublicObjectUrl: () => 'https://cos.example.com/tts/v1/abc.mp3',
      putObject: async () => {
        throw new Error('should not upload when cache hits');
      },
    },
    generateAudioBuffer: async () => {
      throw new Error('should not generate when cache hits');
    },
  });

  const result = await service.fetchAudioUrl({ text: 'Hello there.' });
  assert.equal(result.cacheStatus, 'HIT');
  assert.equal(result.url, 'https://cos.example.com/tts/v1/abc.mp3');
  assert.match(result.cacheKey, /^tts\/v1\/.+\.mp3$/);
});

test('fetchAudioUrl uploads and returns public URL when cache misses', async () => {
  let uploaded = false;
  const service = new TtsService({
    storageService: {
      isConfigured: () => true,
      headObject: async () => false,
      getObjectBuffer: async () => Buffer.from('unused'),
      getPublicObjectUrl: () => 'https://cos.example.com/tts/v1/xyz.mp3',
      putObject: async () => {
        uploaded = true;
      },
    },
    generateAudioBuffer: async () => Buffer.from('generated-audio'),
  });

  const result = await service.fetchAudioUrl({ text: 'Nice to meet you.' });
  assert.equal(result.cacheStatus, 'MISS');
  assert.equal(result.url, 'https://cos.example.com/tts/v1/xyz.mp3');
  assert.equal(uploaded, true);
});

test('InMemoryTtsRateLimiter blocks when request budget is exhausted', () => {
  let now = 0;
  const limiter = new InMemoryTtsRateLimiter({
    maxRequests: 2,
    windowMs: 60_000,
    now: () => now,
  });

  assert.equal(limiter.check('user-1').allowed, true);
  assert.equal(limiter.check('user-1').allowed, true);

  const blocked = limiter.check('user-1');
  assert.equal(blocked.allowed, false);
  assert.ok(typeof blocked.retryAfterMs === 'number' && blocked.retryAfterMs > 0);

  now = 60_001;
  assert.equal(limiter.check('user-1').allowed, true);
});
