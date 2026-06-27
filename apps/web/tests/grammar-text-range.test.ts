import assert from 'node:assert/strict';
import test from 'node:test';
import { findFlexibleTextRange } from '../src/views/practice/utils/grammarTextRange';
import { buildGrammarRanges } from '../src/views/practice/utils/grammarRanges';

test('单词语法单元不会匹配到另一个单词内部', () => {
  assert.deepEqual(findFlexibleTextRange('This is my grandpa.', 'is', 0), { start: 5, end: 7 });
});

test('语法短语仍按完整文本范围匹配', () => {
  assert.deepEqual(findFlexibleTextRange('This is my grandpa.', 'This is', 0), { start: 0, end: 7 });
});

test('缩写语法单元仍可匹配单词内部的撇号结构', () => {
  assert.deepEqual(findFlexibleTextRange("She's a doctor.", "'s", 0), { start: 3, end: 5 });
});

test('缩写主语可匹配到撇号前的代词部分', () => {
  assert.deepEqual(findFlexibleTextRange("Look! He's tall and strong.", 'He', 0), { start: 6, end: 8 });
});

test('同句同时存在 He 和 He\\'s 时，独立 He 优先匹配独立单词位置', () => {
  const ranges = buildGrammarRanges("He's tall and strong. He has short hair.", [
    { id: 'standalone-he', role: 'subject', text: 'He', chineseText: '第二句主语', explanation: '', order: 1 },
    { id: 'contraction', role: 'subject', text: "He's", chineseText: '第一句主语', explanation: '', order: 2 },
  ]);

  assert.deepEqual(
    ranges.map((item) => ({ id: item.unit.id, start: item.start, end: item.end })),
    [
      { id: 'standalone-he', start: 22, end: 24 },
      { id: 'contraction', start: 0, end: 4 },
    ],
  );
});

test('相同语法单元可从指定游标继续匹配下一次', () => {
  assert.deepEqual(findFlexibleTextRange('It is what it is.', 'is', 5), { start: 14, end: 16 });
});

test('缩写整体结构会给更细粒度的连续子结构让位', () => {
  const ranges = buildGrammarRanges("He's tall and He is strong.", [
    { id: 'hes', role: 'other', text: "He's", chineseText: '', explanation: '', order: 1 },
    { id: 'he-1', role: 'subject', text: 'He', chineseText: '', explanation: '', order: 2 },
    { id: 'be', role: 'predicate', text: "'s", chineseText: '', explanation: '', order: 3 },
    { id: 'he-2', role: 'subject', text: 'He', chineseText: '', explanation: '', order: 4 },
  ]);

  assert.deepEqual(
    ranges.map((item) => ({ id: item.unit.id, start: item.start, end: item.end })),
    [
      { id: 'he-1', start: 0, end: 2 },
      { id: 'be', start: 2, end: 4 },
      { id: 'he-2', start: 14, end: 16 },
    ],
  );
});

test('重复文本可通过 occurrence 精确绑定到指定出现位置', () => {
  const ranges = buildGrammarRanges("He's tall and He is strong.", [
    { id: 'he-2', role: 'subject', text: 'He', chineseText: '第二个 He', explanation: '', occurrence: 2, order: 1 },
    { id: 'be', role: 'predicate', text: "'s", chineseText: '', explanation: '', occurrence: 1, order: 2 },
    { id: 'he-1', role: 'subject', text: 'He', chineseText: '第一个 He', explanation: '', occurrence: 1, order: 3 },
  ]);

  assert.deepEqual(
    ranges.map((item) => ({ id: item.unit.id, text: item.unit.chineseText, start: item.start, end: item.end })),
    [
      { id: 'he-2', text: '第二个 He', start: 14, end: 16 },
      { id: 'be', text: '', start: 2, end: 4 },
      { id: 'he-1', text: '第一个 He', start: 0, end: 2 },
    ],
  );
});
