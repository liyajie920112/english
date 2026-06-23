import assert from 'node:assert/strict';

import {
  buildTtsPrewarmGroups,
  removeSuccessfulTtsSelections,
} from '../src/pages/studio/tts-prewarm-groups';

const rows = Array.from({ length: 12 }, (_, index) => ({
  key: `row-${index + 1}`,
  text: `Sentence ${index + 1}`,
}));

const groups = buildTtsPrewarmGroups(rows, 5);
assert.deepEqual(groups.map((group) => group.itemKeys.length), [5, 5, 2]);
assert.deepEqual(groups.map((group) => group.label), ['第 1 组', '第 2 组', '第 3 组']);

assert.deepEqual(
  removeSuccessfulTtsSelections(
    rows.map((row) => row.key),
    ['row-2', 'row-4', 'missing-key'],
  ),
  rows.map((row) => row.key).filter((key) => key !== 'row-2' && key !== 'row-4'),
);

console.log('tts prewarm grouping passed');
