import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReviewPracticeQuestions } from './review-practice-builder';

const sentence = {
  publicId: 'sen_example',
  englishText: 'I like apples and apples.',
  chineseText: '我喜欢苹果。',
  audioUrl: null,
  analysis: null,
  wordMeta: null,
  learningUnits: null,
  grammarUnits: null,
  teachingNotes: null,
  chapter: {
    publicId: 'cha_example',
    title: '示例章节',
    course: { publicId: 'cou_example', title: '示例课程', coverUrl: null },
  },
};

test('同一句中的多个错词先逐个独立听写，再合并到原句中填空', () => {
  const questions = buildReviewPracticeQuestions([
    { id: 11, itemType: 'word', sourceType: 'wrong_word', targetText: 'apples', targetMeaning: '苹果', sentence },
    { id: 12, itemType: 'word', sourceType: 'wrong_word', targetText: 'like', targetMeaning: '喜欢', sentence },
  ]);

  assert.deepEqual(questions.map((item) => item.kind), ['word_dictation', 'word_dictation', 'word_cloze']);
  assert.deepEqual(questions[0]?.reviewItems.map((item) => item.id), [11]);
  assert.deepEqual(questions[1]?.reviewItems.map((item) => item.id), [12]);
  assert.deepEqual(questions[2]?.reviewItems.map((item) => item.id), [11, 12]);
  assert.deepEqual(questions[2]?.targetTokenIndexes, { '11': [2, 4], '12': [1] });
});

test('同一句中的单词项先做独立听写和句中填空，再练完整句', () => {
  const questions = buildReviewPracticeQuestions([
    { id: 21, itemType: 'word', sourceType: 'wrong_word', targetText: 'apples', targetMeaning: '苹果', sentence },
    { id: 22, itemType: 'sentence', sourceType: 'wrong_sentence', targetText: sentence.englishText, targetMeaning: sentence.chineseText, sentence },
  ]);

  assert.deepEqual(questions.map((item) => item.kind), ['word_dictation', 'word_cloze', 'sentence_dictation']);
  assert.deepEqual(questions.map((item) => item.order), [0, 1, 2]);
});

test('关联句子中找不到目标词时降级为独立单词听写', () => {
  const questions = buildReviewPracticeQuestions([
    { id: 31, itemType: 'word', sourceType: 'fav_word', targetText: 'banana', targetMeaning: '香蕉', sentence },
  ]);

  assert.equal(questions[0]?.kind, 'word_dictation');
  assert.equal(questions[0]?.sentence, undefined);
});
