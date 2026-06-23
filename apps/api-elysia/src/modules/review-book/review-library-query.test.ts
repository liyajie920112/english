import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewBookLibraryQuerySchema } from '@english/schemas';

test('复习资料库分页参数默认每页20条', () => {
  const result = reviewBookLibraryQuerySchema.parse({});

  assert.equal(result.page, 1);
  assert.equal(result.pageSize, 20);
  assert.equal(result.category, 'all');
  assert.equal(result.dueToday, false);
});

test('复习资料库支持搜索、分类、课程和今日待复习过滤', () => {
  const result = reviewBookLibraryQuerySchema.parse({
    page: '2',
    pageSize: '20',
    keyword: ' apples ',
    category: 'wrong',
    coursePublicId: 'crs_123456789012',
    dueToday: 'true',
  });

  assert.deepEqual(result, {
    page: 2,
    pageSize: 20,
    keyword: 'apples',
    category: 'wrong',
    coursePublicId: 'crs_123456789012',
    dueToday: true,
  });
});
