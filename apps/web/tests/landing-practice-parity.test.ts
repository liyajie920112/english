import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  LANDING_GRAMMAR_UNITS,
  LANDING_PRACTICE_SENTENCE,
  LANDING_WORD_META,
} from '../src/views/landing/data/landingPracticeSentence.ts';

test('首页示例句提供正式答案卡需要的逐词学习信息', async () => {
  const source = await readFile(
    new URL('../src/views/landing/components/LandingDictationExperience.vue', import.meta.url),
    'utf8',
  );

  assert.match(source, /landingPracticeSentence/);
  assert.match(source, /LANDING_WORD_META/);
  assert.match(source, /LANDING_GRAMMAR_UNITS/);
  assert.equal(LANDING_PRACTICE_SENTENCE.englishText, 'Small steps every day lead to big changes.');
  assert.equal(LANDING_WORD_META.length, 8);
  assert.ok(LANDING_WORD_META.every((item) => item.usPhonetic && item.pos && item.meaning));
  assert.ok(LANDING_GRAMMAR_UNITS.some((item) => item.role === 'subject'));
  assert.ok(LANDING_GRAMMAR_UNITS.some((item) => item.role === 'predicate'));
});

test('首页默认和完成状态使用正式详细答案卡', async () => {
  const source = await readFile(
    new URL('../src/views/landing/components/LandingDictationExperience.vue', import.meta.url),
    'utf8',
  );

  assert.match(source, /LANDING_WORD_META/);
  assert.match(source, /LANDING_GRAMMAR_UNITS/);
  assert.match(source, /:answer-overall-phonetic=/);
  assert.match(source, /:answer-grammar-units=/);
  assert.match(source, /answer-display-style="detailed"/);
  assert.match(source, /:show-inline-answer="phase === 'preview' \|\| phase === 'completed'"/);
  assert.match(source, /:answer-preview-visible="phase === 'active' && answerVisible"/);
});

test('进入听写后保留正式练习页的显示答案切换', async () => {
  const source = await readFile(
    new URL('../src/views/landing/components/LandingDictationExperience.vue', import.meta.url),
    'utf8',
  );

  assert.match(source, /:show-toggle-answer="phase === 'active'"/);
  assert.match(source, /answerVisible\.value = !answerVisible\.value/);
  assert.doesNotMatch(source, /attemptCount\.value >= 3/);
});

test('首页听写沿用正式练习页的答案与重播快捷键', async () => {
  const source = await readFile(
    new URL('../src/views/landing/components/LandingDictationExperience.vue', import.meta.url),
    'utf8',
  );

  assert.match(source, /event\.ctrlKey && event\.key === ';'/);
  assert.match(source, /event\.ctrlKey && event\.key === "'"/);
});
