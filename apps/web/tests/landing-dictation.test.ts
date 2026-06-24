import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateDictationWords,
  normalizeDictationWord,
  splitDictationSentence,
  startsDictationFromKey,
} from '../src/views/landing/utils/landingDictation.ts';

test('听写句子按单词拆分并保留末尾标点', () => {
  assert.deepEqual(splitDictationSentence('I can learn English step by step.'), [
    'I',
    'can',
    'learn',
    'English',
    'step',
    'by',
    'step.',
  ]);
});

test('听写校验忽略大小写和单词末尾标点', () => {
  assert.equal(normalizeDictationWord('Step.'), 'step');
  assert.equal(normalizeDictationWord('ENGLISH'), 'english');
});

test('听写校验返回错误项、正确项和完成状态', () => {
  const result = evaluateDictationWords(
    ['I', 'can', 'learn', 'English'],
    ['i', 'can', 'learns', 'english'],
  );

  assert.deepEqual(result.correctIndexes, [0, 1, 3]);
  assert.deepEqual(result.wrongIndexes, [2]);
  assert.equal(result.completed, false);
});

test('全部单词正确时完成听写', () => {
  const result = evaluateDictationWords(
    ['I', 'can', 'learn', 'English'],
    ['i', 'can', 'learn', 'english'],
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
