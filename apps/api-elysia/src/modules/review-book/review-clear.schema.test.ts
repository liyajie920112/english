import assert from 'node:assert/strict';
import test from 'node:test';
import { clearReviewBookSchema } from '@english/schemas';

test('批量清空复习本支持当前筛选条件', () => {
  const result = clearReviewBookSchema.parse({
    keyword: ' apples ',
    category: 'wrong',
    coursePublicId: 'crs_123456789012',
    dueToday: true,
  });

  assert.deepEqual(result, {
    keyword: 'apples',
    category: 'wrong',
    coursePublicId: 'crs_123456789012',
    dueToday: true,
  });
});
