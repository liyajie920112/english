import assert from 'node:assert/strict';
import test from 'node:test';
import { partitionTodayReviewItems } from './review-today-state';

test('今日已完成的复习项不再进入待复习列表', () => {
  const result = partitionTodayReviewItems(
    [
      { id: 1, lastReviewedAt: new Date('2026-06-23T01:00:00.000Z') },
      { id: 2, lastReviewedAt: null },
      { id: 3, lastReviewedAt: new Date('2026-06-22T01:00:00.000Z') },
    ],
    '2026-06-23',
  );

  assert.deepEqual(result.remaining.map((item) => item.id), [2, 3]);
  assert.deepEqual(result.completed.map((item) => item.id), [1]);
});

test('全部完成时待复习列表和待复习数量均为零', () => {
  const result = partitionTodayReviewItems(
    [
      { id: 1, lastReviewedAt: new Date('2026-06-23T01:00:00.000Z') },
      { id: 2, lastReviewedAt: new Date('2026-06-23T08:00:00.000Z') },
    ],
    '2026-06-23',
  );

  assert.equal(result.remaining.length, 0);
  assert.equal(result.completed.length, 2);
});
