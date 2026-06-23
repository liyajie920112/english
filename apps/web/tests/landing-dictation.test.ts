import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateDictationWords,
  normalizeDictationWord,
  splitDictationSentence,
  startsDictationFromKey,
} from '../src/views/landing/utils/landingDictation.ts';

test('听写句子按单词拆分并保留末尾标点', () => {
  assert.deepEqual(splitDictationSentence('Small steps every day lead to big changes.'), [
    'Small',
    'steps',
    'every',
    'day',
    'lead',
    'to',
    'big',
    'changes.',
  ]);
});

test('听写校验忽略大小写和单词末尾标点', () => {
  assert.equal(normalizeDictationWord('Changes.'), 'changes');
  assert.equal(normalizeDictationWord('SMALL'), 'small');
});

test('听写校验返回错误项、正确项和完成状态', () => {
  const result = evaluateDictationWords(
    ['Small', 'steps', 'every', 'day'],
    ['small', 'step', 'every', 'day'],
  );

  assert.deepEqual(result.correctIndexes, [0, 2, 3]);
  assert.deepEqual(result.wrongIndexes, [1]);
  assert.equal(result.completed, false);
});

test('全部单词正确时完成听写', () => {
  const result = evaluateDictationWords(
    ['Small', 'steps', 'every', 'day'],
    ['small', 'steps', 'every', 'day'],
  );

  assert.deepEqual(result.wrongIndexes, []);
  assert.equal(result.completed, true);
});

test('预览状态仅由空格或回车开始听写', () => {
  assert.equal(startsDictationFromKey('Enter'), true);
  assert.equal(startsDictationFromKey(' '), true);
  assert.equal(startsDictationFromKey('Space'), true);
  assert.equal(startsDictationFromKey('a'), false);
});
