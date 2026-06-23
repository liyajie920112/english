import test from 'node:test';
import assert from 'node:assert/strict';
import { updateProfileSchema } from '@english/schemas';

test('updateProfileSchema accepts pronunciation settings', () => {
  const parsed = updateProfileSchema.safeParse({
    ttsVoice: '501008',
    settings: {
      pronunciation: {
        ttsVoice: '501008',
        ttsRate: -2,
        ttsVolume: 80,
      },
    },
  });

  assert.equal(parsed.success, true);
});

test('updateProfileSchema rejects Tencent TTS rates outside -2 to 2', () => {
  const parsed = updateProfileSchema.safeParse({
    settings: {
      pronunciation: {
        ttsVoice: '501008',
        ttsRate: 2.1,
      },
    },
  });

  assert.equal(parsed.success, false);
});

test('updateProfileSchema rejects deprecated tts rate and volume fields', () => {
  const parsed = updateProfileSchema.safeParse({
    ttsRate: 1.2,
    ttsVolume: 80,
  });

  assert.equal(parsed.success, false);
});
