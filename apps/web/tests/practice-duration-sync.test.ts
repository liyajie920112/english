import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateUnsyncedPracticeSeconds } from '../src/views/practice/utils/practiceDurationSync.ts';

test('续练时只提交自上次保存后新增的练习时长', () => {
  assert.equal(calculateUnsyncedPracticeSeconds(125, 100), 25);
});

test('重新开始后按本轮计时提交练习时长', () => {
  assert.equal(calculateUnsyncedPracticeSeconds(12, 0), 12);
});

test('计时回退时不提交负数练习时长', () => {
  assert.equal(calculateUnsyncedPracticeSeconds(8, 10), 0);
});
