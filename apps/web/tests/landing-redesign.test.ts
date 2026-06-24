import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('公开首页使用沉浸听写体验并移除旧营销区块', async () => {
  const source = await readFile(
    new URL('../src/views/landing/LandingView.vue', import.meta.url),
    'utf8',
  );

  assert.match(source, /LandingDictationExperience/);
  assert.match(source, /LandingLearningLoop/);
  assert.match(source, /LandingCourseStrip/);
  assert.doesNotMatch(source, /LandingStats/);
  assert.doesNotMatch(source, /LandingFeatures/);
  assert.doesNotMatch(source, /LandingOutcomes/);
  assert.doesNotMatch(source, /LandingTestimonials/);
});

test('首页听写体验不调用登录、配额、进度或在线 TTS 接口', async () => {
  const source = await readFile(
    new URL('../src/views/landing/components/LandingDictationExperience.vue', import.meta.url),
    'utf8',
  );

  assert.match(source, /landing-small-steps\.mp3/);
  assert.doesNotMatch(source, /getTtsAudioUrl|practice-quota|chapter-progress|useAuth|\/tts/);
});

test('首页顶部导航固定并为正文和锚点预留空间', async () => {
  const [headerSource, viewSource] = await Promise.all([
    readFile(
      new URL('../src/views/landing/components/LandingHeader.vue', import.meta.url),
      'utf8',
    ),
    readFile(new URL('../src/views/landing/LandingView.vue', import.meta.url), 'utf8'),
  ]);

  assert.match(headerSource, /position:\s*fixed/);
  assert.match(headerSource, /inset:\s*0 0 auto/);
  assert.match(viewSource, /padding-top:\s*68px/);
  assert.match(viewSource, /scroll-margin-top:\s*84px/);
});
