import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

async function readSource(relativePath: string) {
  return readFile(new URL(`../src/${relativePath}`, import.meta.url), 'utf8');
}

test('智能复习拥有独立路由和会话 composable', async () => {
  const [router, view, practiceView, composable] = await Promise.all([
    readSource('router/index.ts'),
    readSource('views/review/ReviewPracticeView.vue'),
    readSource('views/practice/PracticeView.vue'),
    readSource('composables/useReviewPracticeSession.ts'),
  ]);

  assert.match(router, /\/review-book\/practice/);
  assert.match(router, /review-practice/);
  assert.match(view, /PracticeWorkspace/);
  assert.match(practiceView, /PracticeWorkspace/);
  assert.doesNotMatch(view, /ReviewPracticeQuestionPanel/);
  assert.doesNotMatch(view, /ReviewPracticeSummary/);
  assert.doesNotMatch(view, /wordInputValues/);
  assert.match(view, /:model-value="session\.answers\.value"/);
  assert.match(view, /@update:model-value="session\.answers\.value = \$event"/);
  assert.match(composable, /sessionStorage/);
  assert.match(composable, /submitReviewPracticeResults/);
  assert.match(composable, /shouldDeferReviewItemSubmission/);
  assert.match(composable, /completedQuestionKeys/);
  assert.match(composable, /settledResults/);
  assert.match(composable, /syncReviewPracticeTime/);
  assert.match(composable, /const empty = shallowRef\(false\)/);
  assert.match(composable, /empty\.value = payload\.questions\.length === 0/);
  assert.match(composable, /completed\.value = false/);
  assert.match(view, /session\.empty\.value/);
  assert.match(view, /今日没有待复习任务/);
  assert.match(view, /playKeyTapFx/);
  assert.match(view, /function handleInputWord\(index: number\)/);
  assert.match(view, /@input-word="handleInputWord"/);
  assert.match(view, /function onGlobalKeydown\(event: KeyboardEvent\)/);
  assert.match(view, /session\.questionSubmitted\.value && event\.key === 'Enter'/);
  assert.match(view, /window\.addEventListener\('keydown', onGlobalKeydown\)/);
  assert.match(view, /window\.removeEventListener\('keydown', onGlobalKeydown\)/);
});

test('复习本开始按钮导航到智能复习页，今日清单仍保留筛选行为', async () => {
  const source = await readSource('composables/useReviewBook.ts');

  assert.match(source, /router\.push\(\{ name: 'review-practice' \}\)/);
  assert.match(source, /function openTodayList\(\)/);
  assert.match(source, /smartReviewMode\.value = true/);
});
