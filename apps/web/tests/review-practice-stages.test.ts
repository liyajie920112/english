import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldDeferReviewItemSubmission } from '../src/utils/reviewPracticeStages';

const questions = [
  { key: 'preview:1', reviewItems: [{ id: 1 }] },
  { key: 'preview:2', reviewItems: [{ id: 2 }] },
  { key: 'cloze', reviewItems: [{ id: 1 }, { id: 2 }] },
];

test('目标词后面还有句中练习时延迟提交', () => {
  assert.equal(shouldDeferReviewItemSubmission(questions, 0, 1), true);
  assert.equal(shouldDeferReviewItemSubmission(questions, 1, 2), true);
});

test('到达最后一个包含该复习项的阶段时允许提交', () => {
  assert.equal(shouldDeferReviewItemSubmission(questions, 2, 1), false);
  assert.equal(shouldDeferReviewItemSubmission(questions, 2, 2), false);
});
