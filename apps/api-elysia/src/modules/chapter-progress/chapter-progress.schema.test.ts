import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completeChapterPracticeSchema,
  resetChapterPracticeSchema,
  touchChapterPracticeSchema,
  updateProfileSchema,
} from '@english/schemas';

test('chapter progress schemas accept payloads without difficulty', () => {
  const completeParsed = completeChapterPracticeSchema.safeParse({
    chapterId: 1,
    practiceMode: 'translate',
    segmented: true,
    durationSeconds: 12,
    currentSentenceIndex: 2,
    currentPracticeItemIndex: 3,
  });
  const touchParsed = touchChapterPracticeSchema.safeParse({
    chapterId: 1,
    practiceMode: 'dictation',
    segmented: true,
    durationSeconds: 8,
    currentSentenceIndex: 1,
    currentPracticeItemIndex: 1,
  });
  const resetParsed = resetChapterPracticeSchema.safeParse({
    chapterId: 1,
    practiceMode: 'listening',
    segmented: false,
  });

  assert.equal(completeParsed.success, true);
  assert.equal(touchParsed.success, true);
  assert.equal(resetParsed.success, true);
});

test('updateProfileSchema no longer accepts practiceDifficulty', () => {
  const parsed = updateProfileSchema.safeParse({
    practiceDifficulty: 'advanced',
  });

  assert.equal(parsed.success, false);
});
