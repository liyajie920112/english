import assert from 'node:assert/strict';
import test from 'node:test';
import { findFlexibleTextRange } from '../src/views/practice/utils/grammarTextRange';

test('单词语法单元不会匹配到另一个单词内部', () => {
  assert.deepEqual(findFlexibleTextRange('This is my grandpa.', 'is', 0), { start: 5, end: 7 });
});

test('语法短语仍按完整文本范围匹配', () => {
  assert.deepEqual(findFlexibleTextRange('This is my grandpa.', 'This is', 0), { start: 0, end: 7 });
});

test('缩写语法单元仍可匹配单词内部的撇号结构', () => {
  assert.deepEqual(findFlexibleTextRange("She's a doctor.", "'s", 0), { start: 3, end: 5 });
});

test('相同语法单元可从指定游标继续匹配下一次', () => {
  assert.deepEqual(findFlexibleTextRange('It is what it is.', 'is', 5), { start: 14, end: 16 });
});
