import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { resolveBrowserTtsPlaybackRate } from '../src/utils/ttsPlaybackRate';

test('browser TTS rate maps -2 to 2 into a natural playback range', () => {
  assert.equal(resolveBrowserTtsPlaybackRate(-2), 0.75);
  assert.equal(resolveBrowserTtsPlaybackRate(-1), 0.875);
  assert.equal(resolveBrowserTtsPlaybackRate(0), 1);
  assert.equal(resolveBrowserTtsPlaybackRate(1), 1.125);
  assert.equal(resolveBrowserTtsPlaybackRate(2), 1.25);
});

test('browser TTS rate clamps invalid levels', () => {
  assert.equal(resolveBrowserTtsPlaybackRate(-10), 0.75);
  assert.equal(resolveBrowserTtsPlaybackRate(10), 1.25);
  assert.equal(resolveBrowserTtsPlaybackRate(Number.NaN), 1);
});

test('practice TTS keeps Tencent speed neutral and applies browser playback rate', async () => {
  const source = await readFile(
    new URL('../src/composables/usePracticeAudio.ts', import.meta.url),
    'utf8',
  );

  assert.doesNotMatch(source, /rate:\s*options\.ttsPlaybackOptions\.value\.rate/);
  assert.doesNotMatch(source, /voice:\s*options\.ttsPlaybackOptions\.value\.voice/);
  assert.match(source, /provider:\s*`t_\$\{options\.ttsPlaybackOptions\.value\.voice\}`/);
  assert.match(
    source,
    /audioPlayer\.playbackRate\s*=\s*resolveBrowserTtsPlaybackRate\(options\.ttsPlaybackOptions\.value\.rate\)/,
  );
});

test('settings preview keeps Tencent speed neutral and applies browser playback rate', async () => {
  const source = await readFile(
    new URL('../src/components/UserSettingsModal.vue', import.meta.url),
    'utf8',
  );

  assert.doesNotMatch(source, /rate:\s*pronunciationForm\.value\.ttsRate/);
  assert.doesNotMatch(source, /voice:\s*pronunciationForm\.value\.ttsVoice/);
  assert.match(source, /provider:\s*`t_\$\{pronunciationForm\.value\.ttsVoice\}`/);
  assert.match(
    source,
    /previewAudio\.playbackRate\s*=\s*resolveBrowserTtsPlaybackRate\(pronunciationForm\.value\.ttsRate\)/,
  );
});

test('public Tencent TTS route always synthesizes at neutral speed', async () => {
  const source = await readFile(
    new URL('../../api-elysia/src/modules/tts/tts.controller.ts', import.meta.url),
    'utf8',
  );

  assert.doesNotMatch(source, /speed:\s*parsed\.rate/);
  assert.match(source, /speed:\s*0/);
});

test('Tencent encoded providers never append a separate voice query parameter', async () => {
  const source = await readFile(
    new URL('../src/composables/useTtsCache.ts', import.meta.url),
    'utf8',
  );

  assert.match(
    source,
    /options\?\.voice\s*&&\s*!options\.provider\?\.startsWith\('t_'\)/,
  );
});

test('practice voice preference uses the DaisyUI select component', async () => {
  const source = await readFile(
    new URL('../src/views/practice/components/PracticeTopBar.vue', import.meta.url),
    'utf8',
  );

  assert.match(
    source,
    /class="select select-bordered select-sm w-full"/,
  );
  assert.doesNotMatch(source, /\.practice-settings-select/);
});

test('practice shows an eye-catching review message above each word for three seconds', async () => {
  const practiceSource = await readFile(
    new URL('../src/views/practice/PracticeView.vue', import.meta.url),
    'utf8',
  );
  const rowSource = await readFile(
    new URL('../src/views/practice/components/WordInputRow.vue', import.meta.url),
    'utf8',
  );

  assert.doesNotMatch(practiceSource, /recordReviewSentence/);
  assert.doesNotMatch(practiceSource, /maybeRecordReviewSentence/);
  assert.match(practiceSource, /:review-added-indexes="reviewAddedWordIndexes"/);
  assert.match(practiceSource, /}, 3000\),/);
  assert.match(rowSource, /reviewAddedIndexes:\s*number\[\]/);
  assert.match(rowSource, /reviewAddedIndexes\.includes\(index\)/);
  assert.match(
    rowSource,
    /v-if="reviewAddedIndexes\.includes\(index\)"[\s\S]*?已加入复习本[\s\S]*?<div class="word-input-wrap">/,
  );
  assert.match(rowSource, /\.word-review-status\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?background:/);
});
