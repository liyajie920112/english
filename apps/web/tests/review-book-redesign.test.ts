import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

async function readSource(relativePath: string) {
  return readFile(new URL(`../src/${relativePath}`, import.meta.url), 'utf8');
}

test('review book prioritizes today smart review with Ebbinghaus guidance', async () => {
  const summary = await readSource('components/review-book/ReviewBookSummaryPanel.vue');

  assert.match(summary, /今日智能复习/);
  assert.match(summary, /艾宾浩斯记忆曲线/);
  assert.match(summary, /查看今日清单/);
  assert.match(summary, /var\(--color-primary\)/);
  assert.doesNotMatch(summary, /summary-primary/);
  assert.doesNotMatch(summary, /summary-panel/);
});

test('review book uses theme-aware library components instead of slate-only panels', async () => {
  const view = await readSource('views/review/ReviewBookView.vue');
  const courses = await readSource('components/review-book/ReviewBookCourseStrip.vue');
  const filters = await readSource('components/review-book/ReviewBookFilterBar.vue');
  const records = await readSource('components/review-book/ReviewBookRecordList.vue');
  const combined = [view, courses, filters, records].join('\n');

  assert.match(view, /把容易忘的内容，在最合适的时间重新记住/);
  assert.match(view, /@show-today-list="openTodayList"/);
  assert.match(courses, /course-filter-card/);
  assert.match(courses, /review-due-badge/);
  assert.match(filters, /复习资料库/);
  assert.match(filters, /review-category-tab\.is-active/);
  assert.match(records, /review-record-accent/);
  assert.match(records, /review-due-badge/);
  assert.match(records, /review-source-badge/);
  assert.doesNotMatch(combined, /text-slate-|bg-slate-|border-slate-/);
  assert.doesNotMatch(combined, /badge-warning|badge-error|badge-info|badge-secondary/);
});

test('review book composable supports opening the today list without opening detail', async () => {
  const source = await readSource('composables/useReviewBook.ts');

  assert.match(source, /function openTodayList\(\)/);
  assert.match(source, /smartReviewMode\.value = true/);
  assert.match(source, /selectedCourse\.value = 'all'/);
  assert.match(source, /openTodayList,/);
});

test('smart review button stays clickable and shows a completion dialog when no task remains', async () => {
  const summary = await readSource('components/review-book/ReviewBookSummaryPanel.vue');
  const view = await readSource('views/review/ReviewBookView.vue');
  const composable = await readSource('composables/useReviewBook.ts');

  assert.doesNotMatch(summary, /:disabled="!smartReviewBadgeCount"/);
  assert.match(composable, /reviewCompletePromptVisible/);
  assert.match(composable, /if \(!smartReviewBadgeCount\.value\)/);
  assert.match(view, /今天的复习任务已经完成/);
  assert.match(view, /明天再来继续巩固/);
});

test('review library uses server pagination with a 20 item page size', async () => {
  const view = await readSource('views/review/ReviewBookView.vue');
  const composable = await readSource('composables/useReviewBook.ts');
  const api = await readSource('api/content.ts');

  assert.match(composable, /const pageSize = 20/);
  assert.match(composable, /getReviewBook\(\{/);
  assert.match(composable, /category:/);
  assert.match(composable, /coursePublicId:/);
  assert.match(composable, /keyword:/);
  assert.match(composable, /dueToday:/);
  assert.match(api, /ReviewBookPageResponse/);
  assert.match(view, /ReviewBookPagination/);
});

test('review detail dialog is read-only and does not expose review or remove actions', async () => {
  const view = await readSource('views/review/ReviewBookView.vue');

  assert.doesNotMatch(view, /review-detail-actions/);
  assert.doesNotMatch(view, />\s*我记住了\s*</);
  assert.doesNotMatch(view, />\s*再复习一次\s*</);
});

test('clear current filter uses an explicit consequence dialog instead of browser confirm', async () => {
  const view = await readSource('views/review/ReviewBookView.vue');
  const composable = await readSource('composables/useReviewBook.ts');

  assert.match(view, /确认清空当前筛选/);
  assert.match(view, /不再参与智能复习/);
  assert.match(view, /不会删除原课程和练习记录/);
  assert.match(view, /不可撤销/);
  assert.match(composable, /clearPromptVisible/);
  assert.match(composable, /clearReviewBookItems/);
  assert.doesNotMatch(composable, /window\.confirm/);
});
