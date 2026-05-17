import test from 'node:test';
import assert from 'node:assert/strict';
import { updateProfileSchema } from '@english/schemas';

test('updateProfileSchema accepts pronunciation settings', () => {
  const parsed = updateProfileSchema.safeParse({
    ttsVoice: 'uk_male',
  });

  assert.equal(parsed.success, true);
});

test('updateProfileSchema rejects deprecated tts rate and volume fields', () => {
  const parsed = updateProfileSchema.safeParse({
    ttsRate: 1.2,
    ttsVolume: 80,
  });

  assert.equal(parsed.success, false);
});
