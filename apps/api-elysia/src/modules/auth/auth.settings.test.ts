import test from 'node:test';
import assert from 'node:assert/strict';
import { updateProfileSchema } from '@english/schemas';

test('updateProfileSchema accepts pronunciation settings', () => {
  const parsed = updateProfileSchema.safeParse({
    ttsVoice: 'en-GB-RyanNeural',
    ttsRate: 1.2,
    ttsVolume: 80,
  });

  assert.equal(parsed.success, true);
});

test('updateProfileSchema rejects out-of-range pronunciation settings', () => {
  const parsed = updateProfileSchema.safeParse({
    ttsRate: 2.5,
    ttsVolume: 120,
  });

  assert.equal(parsed.success, false);
});
