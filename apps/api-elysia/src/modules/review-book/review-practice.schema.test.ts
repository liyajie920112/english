import assert from 'node:assert/strict';
import test from 'node:test';
import {
  submitReviewPracticeSchema,
  syncReviewPracticeTimeSchema,
} from '@english/schemas';

test('智能复习批量提交要求计划日和至少一个结果', () => {
  assert.equal(
    submitReviewPracticeSchema.safeParse({
      planDayKey: '2026-06-23',
      results: [{ reviewItemId: 1, result: 'pass' }],
    }).success,
    true,
  );
  assert.equal(
    submitReviewPracticeSchema.safeParse({
      planDayKey: '2026-06-23',
      results: [],
    }).success,
    false,
  );
});

test('智能复习累计用时只接受非负整数', () => {
  assert.equal(
    syncReviewPracticeTimeSchema.safeParse({
      planDayKey: '2026-06-23',
      totalPracticeSeconds: 90,
    }).success,
    true,
  );
  assert.equal(
    syncReviewPracticeTimeSchema.safeParse({
      planDayKey: '2026-06-23',
      totalPracticeSeconds: -1,
    }).success,
    false,
  );
});
