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
    totalPracticeSeconds: 42,
    durationSeconds: 12,
    currentSentenceIndex: 2,
    currentPracticeItemIndex: 3,
    completedSentencePublicId: 'sen_test12345678',
  });
  const touchParsed = touchChapterPracticeSchema.safeParse({
    chapterId: 1,
    practiceMode: 'dictation',
    segmented: true,
    totalPracticeSeconds: 58,
    durationSeconds: 8,
    currentSentenceIndex: 1,
    currentPracticeItemIndex: 1,
    completedSentencePublicIds: ['sen_test12345678'],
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
