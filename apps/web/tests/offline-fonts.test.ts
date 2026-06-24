import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const sourceFiles = [
  '../src/styles/base.css',
  '../src/api/http.ts',
  '../src/lib/practiceQuotaBlockModal.ts',
  '../src/composables/useAbnormalBehaviorGuard.ts',
  '../src/views/auth/AuthView.vue',
  '../scripts/generate-landing.js',
];

test('Web 端不再加载 Google Fonts 或依赖 Inter 字体', async () => {
  const sources = await Promise.all(
    sourceFiles.map((file) => readFile(new URL(file, import.meta.url), 'utf8')),
  );
  const source = sources.join('\n');

  assert.doesNotMatch(source, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
  assert.doesNotMatch(source, /\bInter\b/);
  assert.match(source, /--app-font-sans/);
});
