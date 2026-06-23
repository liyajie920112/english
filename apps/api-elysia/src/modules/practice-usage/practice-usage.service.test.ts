import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePracticeTimeDelta } from './practice-usage.service';

test('累计练习时长只消费相对服务端已保存值的正增量', () => {
  assert.equal(calculatePracticeTimeDelta(60, 90), 30);
  assert.equal(calculatePracticeTimeDelta(90, 90), 0);
  assert.equal(calculatePracticeTimeDelta(100, 90), 0);
});
