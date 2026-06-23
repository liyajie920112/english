import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('逐词中文释义保留横向间距以区分相邻单词', async () => {
  const source = await readFile(
    new URL('../src/views/practice/components/PracticeAnswerCard.vue', import.meta.url),
    'utf8',
  );

  assert.match(source, /\.answer-meaning\s*\{[\s\S]*?padding-inline:\s*6px;/);
});
