<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue';
import { resolvePosName, resolvePosUnderlineColor } from '../../../config/linguistics';
import PracticeWorkspace from '../../practice/components/PracticeWorkspace.vue';
import { LANDING_PRACTICE_SENTENCE } from '../data/landingPracticeSentence';
import { evaluateDictationWords, splitDictationSentence, startsDictationFromKey } from '../utils/landingDictation';

type DictationPhase = 'preview' | 'active' | 'completed';

const emit = defineEmits<{
  continueLearning: [];
}>();

const phase = shallowRef<DictationPhase>('preview');
const inputWords = ref<string[]>([]);
const activeIndex = shallowRef(0);
const wrongIndexes = ref<number[]>([]);
const correctIndexes = ref<number[]>([]);
const answerVisible = shallowRef(false);
const audioError = shallowRef('');
const wrongShakeNonce = shallowRef(0);
const workspace = useTemplateRef<InstanceType<typeof PracticeWorkspace>>('workspace');

let sentenceAudio: HTMLAudioElement | null = null;
let sentenceAudioSrc = '';
let errorAudio: HTMLAudioElement | null = null;
let successAudio: HTMLAudioElement | null = null;
let typingAudio: HTMLAudioElement | null = null;
let autoAdvanceTimer: number | null = null;

const currentSentence = computed(() => LANDING_PRACTICE_SENTENCE);
const currentUnit = computed(() => ({
  stage: 'sentence' as const,
  text: currentSentence.value.englishText,
  chineseText: currentSentence.value.chineseText || '',
  audioSrc: currentSentence.value.audioSrc,
}));
const targetWords = computed(() => splitDictationSentence(currentUnit.value?.text || ''));
const previewWords = computed(() => splitDictationSentence(currentSentence.value.englishText));
const displayWords = computed(() => (phase.value === 'preview' ? previewWords.value : targetWords.value));
const allIndexes = computed(() => targetWords.value.map((_, index) => index));
const totalPracticeSteps = computed(() => 1);
const hasNextStep = computed(() => false);

const answerItems = computed(() => {
  const wordMetaByWord = new Map(
    (currentSentence.value.wordMeta || []).map((item) => [item.word.trim().toLowerCase(), item]),
  );

  return displayWords.value.map((token) => {
    const punctuation = token.match(/[.,!?]+$/)?.[0] || '';
    const word = token.replace(/[.,!?]+$/g, '');
    const meta = wordMetaByWord.get(word.toLowerCase());
    return {
      word,
      punctuation,
      phonetic: meta?.usPhonetic || '',
      pos: resolvePosName(meta?.pos) || '',
      meaning: meta?.meaning || '',
      underlineColor: resolvePosUnderlineColor(meta?.pos),
    };
  });
});

const readonlyIndexes = computed(() => {
  if (phase.value === 'preview' || phase.value === 'completed') {
    return allIndexes.value;
  }
  return correctIndexes.value;
});

const correctionIndexes = computed(() => []);
const inputEnabled = computed(() => phase.value === 'active');
const statusText = computed(() => {
  if (phase.value === 'preview') return '';
  if (phase.value === 'completed') return '这一句已经写对了';
  if (audioError.value) return audioError.value;
  if (answerVisible.value) return '答案已显示，你可以边核对边继续输入';
  if (wrongIndexes.value.length) return `还有 ${wrongIndexes.value.length} 个单词需要修正`;
  return '听发音，逐词输入句子';
});

const previewPrompt = computed(() => '先完整看一遍答案，准备好后按空格或回车开始听写。');
const introText = computed(() => '不是先看介绍，而是先把这一句真正练一遍。先看答案，再直接完成一次听写。');
const completionMessage = computed(() => '很好，这一句已经完整练完了。');

function clearAutoAdvanceTimer() {
  if (autoAdvanceTimer !== null) {
    window.clearTimeout(autoAdvanceTimer);
    autoAdvanceTimer = null;
  }
}

function resetCurrentStep(phaseValue: DictationPhase = 'preview') {
  clearAutoAdvanceTimer();
  phase.value = phaseValue;
  inputWords.value = phaseValue === 'active' ? targetWords.value.map(() => '') : [...targetWords.value];
  wrongIndexes.value = [];
  correctIndexes.value = [];
  answerVisible.value = false;
  audioError.value = '';
  activeIndex.value = 0;
}

function ensureSentenceAudio() {
  const audioSrc = phase.value === 'preview' ? currentSentence.value.audioSrc : currentUnit.value?.audioSrc || currentSentence.value.audioSrc;
  if (!audioSrc) {
    sentenceAudio?.pause();
    sentenceAudio = null;
    sentenceAudioSrc = '';
    return;
  }

  if (sentenceAudio && sentenceAudioSrc === audioSrc) return;
  sentenceAudio?.pause();
  sentenceAudio = new Audio(audioSrc);
  sentenceAudio.preload = 'auto';
  sentenceAudioSrc = audioSrc;
}

function setupEffectAudio() {
  errorAudio = new Audio('/sounds/error.mp3');
  successAudio = new Audio('/sounds/right.mp3');
  typingAudio = new Audio('/sounds/typing.mp3');
  errorAudio.preload = 'auto';
  successAudio.preload = 'auto';
  typingAudio.preload = 'auto';
  typingAudio.volume = 0.45;
}

async function playSentence() {
  ensureSentenceAudio();
  if (!sentenceAudio) return;
  audioError.value = '';
  sentenceAudio.pause();
  sentenceAudio.currentTime = 0;
  try {
    await sentenceAudio.play();
  } catch {
    audioError.value = '发音暂时无法播放，你仍然可以继续输入';
  }
}

function playEffect(audio: HTMLAudioElement | null) {
  if (!audio) return;
  audio.currentTime = 0;
  void audio.play().catch(() => undefined);
}

function focusWord(index: number) {
  activeIndex.value = index;
  void nextTick(() => workspace.value?.focusWord(index));
}

function activateCurrentStep() {
  phase.value = 'active';
  inputWords.value = targetWords.value.map(() => '');
  wrongIndexes.value = [];
  correctIndexes.value = [];
  answerVisible.value = false;
  audioError.value = '';
  focusWord(0);
  void playSentence();
}

function startDictation() {
  if (phase.value !== 'preview') return;
  activateCurrentStep();
}

function resetSentencePractice() {
  resetCurrentStep('preview');
}

function findEditableIndex(startIndex: number, direction: 1 | -1) {
  let index = startIndex + direction;
  while (index >= 0 && index < targetWords.value.length) {
    if (!readonlyIndexes.value.includes(index)) return index;
    index += direction;
  }
  return startIndex;
}

function onInputWord(index: number) {
  wrongIndexes.value = wrongIndexes.value.filter((item) => item !== index);
  playEffect(typingAudio);
}

function onSpaceWord(index: number) {
  const nextIndex = findEditableIndex(index, 1);
  if (nextIndex === index) {
    submitDictation();
    return;
  }
  focusWord(nextIndex);
}

function onBackspaceEmpty(index: number) {
  const previousIndex = findEditableIndex(index, -1);
  if (previousIndex !== index) focusWord(previousIndex);
}

function submitDictation() {
  if (phase.value !== 'active') return;
  const result = evaluateDictationWords(targetWords.value, inputWords.value);
  correctIndexes.value = result.correctIndexes;
  wrongIndexes.value = result.wrongIndexes;

  if (result.completed) {
    phase.value = 'completed';
    playEffect(successAudio);
    return;
  }

  wrongShakeNonce.value += 1;
  playEffect(errorAudio);
  focusWord(result.wrongIndexes[0] || 0);
}

function toggleAnswer() {
  if (phase.value !== 'active') return;
  answerVisible.value = !answerVisible.value;
  focusWord(wrongIndexes.value[0] ?? activeIndex.value);
}

function onWindowKeydown(event: KeyboardEvent) {
  if (phase.value === 'active' && event.ctrlKey && event.key === ';') {
    event.preventDefault();
    toggleAnswer();
    return;
  }

  if (phase.value === 'active' && event.ctrlKey && event.key === "'") {
    event.preventDefault();
    void playSentence();
    return;
  }

  if (phase.value !== 'preview' || !startsDictationFromKey(event.key)) return;
  const target = event.target;
  if (target instanceof HTMLButtonElement) return;
  event.preventDefault();
  startDictation();
}

onMounted(() => {
  setupEffectAudio();
  ensureSentenceAudio();
  resetCurrentStep('preview');
  window.addEventListener('keydown', onWindowKeydown);
});

onBeforeUnmount(() => {
  clearAutoAdvanceTimer();
  window.removeEventListener('keydown', onWindowKeydown);
  sentenceAudio?.pause();
  errorAudio?.pause();
  successAudio?.pause();
  typingAudio?.pause();
});
</script>

<template>
  <section class="dictation-hero" aria-labelledby="dictation-title">
    <div class="dictation-hero__intro">
      <span class="dictation-hero__eyebrow">体验 1 句 · 整句听写 · 无需登录</span>
      <h1 id="dictation-title">先完成一句，<br />再决定要不要开始。</h1>
      <p>{{ introText }}</p>
    </div>

    <div class="dictation-shell" :class="`dictation-shell--${phase}`">
      <header class="dictation-shell__header">
        <div>
          <span class="dictation-shell__mode">
            <Icon icon="solar:headphones-round-line-duotone" />
            听写体验
          </span>
        </div>
      </header>

      <div v-if="phase === 'preview'" class="dictation-shell__prompt">
        <p>{{ previewPrompt }}</p>
        <button type="button" @click="startDictation">
          <span class="dictation-key">Space</span>
          <span>或</span>
          <span class="dictation-key">Enter</span>
          <strong>开始听写</strong>
        </button>
      </div>

      <PracticeWorkspace
        ref="workspace"
        v-model="inputWords"
        :has-content="true"
        :words="targetWords"
        :active-index="activeIndex"
        :wrong-indexes="wrongIndexes"
        :review-added-indexes="[]"
        :readonly-indexes="readonlyIndexes"
        :correction-indexes="correctionIndexes"
        :input-enabled="inputEnabled"
        :wrong-shake-nonce="wrongShakeNonce"
        :show-input="phase === 'active'"
        :show-inline-answer="phase === 'preview' || phase === 'completed'"
        :answer-preview-visible="phase === 'active' && answerVisible"
        :answer-items="answerItems"
        :answer-chinese-text="phase === 'preview' ? currentSentence.chineseText || '' : currentUnit.chineseText || currentSentence.chineseText || ''"
        :answer-overall-phonetic="currentSentence.overallPhonetic"
        :answer-sentence-text="phase === 'preview' ? currentSentence.englishText : currentUnit.text"
        :answer-grammar-units="currentSentence.grammarUnits || []"
        answer-display-style="detailed"
        :show-hint="false"
        :show-prev="false"
        :show-next="false"
        :show-toggle-answer="phase === 'active'"
        :show-submit="phase === 'active'"
        @input-word="onInputWord"
        @submit-word="submitDictation"
        @space-word="onSpaceWord"
        @backspace-empty="onBackspaceEmpty"
        @activate-word="focusWord"
        @request-start="startDictation"
        @replay="playSentence"
        @toggle-answer="toggleAnswer"
        @submit="submitDictation"
      >
        <template #stage-actions>
          <div v-if="phase === 'active'" class="dictation-stage-chip">
            <strong>{{ currentUnit.chineseText || currentSentence.chineseText }}</strong>
          </div>
        </template>

        <template #after-answer>
          <div v-if="phase === 'completed'" class="dictation-success">
            <span><Icon icon="solar:check-circle-bold" /> {{ completionMessage }}</span>
            <div>
              <button type="button" class="dictation-success__secondary" @click="resetSentencePractice">再练一遍</button>
              <button v-if="!hasNextStep" type="button" class="dictation-success__primary" @click="emit('continueLearning')">
                继续学习更多句子
                <Icon icon="solar:arrow-right-linear" />
              </button>
            </div>
          </div>
        </template>
      </PracticeWorkspace>
    </div>
  </section>
</template>

<style scoped>
.dictation-hero {
  width: min(1180px, calc(100% - 64px));
  margin: 0 auto;
  padding: 82px 0 72px;
}

.dictation-hero__intro {
  display: grid;
  max-width: 820px;
  margin: 0 auto;
  justify-items: center;
  text-align: center;
}

.dictation-hero__eyebrow {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: #126fe4;
  font-size: clamp(15px, 1.05vw, 17px);
  font-weight: 900;
  letter-spacing: 0.08em;
  line-height: 1.4;
  padding: 12px 22px;
  border-radius: 999px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(242, 248, 255, 0.92)),
    radial-gradient(circle at 18% 50%, rgba(18, 111, 228, 0.12), transparent 38%);
  box-shadow:
    inset 0 0 0 1px rgba(18, 111, 228, 0.12),
    0 10px 24px rgba(18, 111, 228, 0.08);
}

.dictation-hero__eyebrow::before {
  content: '';
  width: 34px;
  height: 2px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(18, 111, 228, 0.25), #126fe4);
  box-shadow: 0 0 0 1px rgba(18, 111, 228, 0.04);
}

.dictation-hero__eyebrow::after {
  content: '';
  width: 34px;
  height: 2px;
  border-radius: 999px;
  background: linear-gradient(90deg, #126fe4, rgba(18, 111, 228, 0.25));
  box-shadow: 0 0 0 1px rgba(18, 111, 228, 0.04);
}

.dictation-hero__intro h1 {
  margin: 18px 0 0;
  color: #071a3f;
  font-size: clamp(42px, 6vw, 72px);
  font-weight: 950;
  line-height: 1.08;
  letter-spacing: -0.075em;
}

.dictation-hero__intro p {
  max-width: 680px;
  margin: 22px 0 0;
  color: #657791;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.8;
}

.dictation-shell {
  --accent: #126fe4;
  --color-primary: #126fe4;
  --color-base-100: #ffffff;
  --color-base-200: #f4f8fd;
  --color-base-300: #dce7f5;
  --color-base-content: #10284d;
  display: flex;
  min-height: 480px;
  margin-top: 40px;
  flex-direction: column;
  overflow: visible;
  border: 1px solid #d7e4f3;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 24px 70px rgba(40, 84, 139, 0.12);
}

.dictation-shell__header {
  display: flex;
  min-height: 58px;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 20px;
  padding: 16px 24px 0;
}

.dictation-shell__header > div {
  display: grid;
  gap: 5px;
}

.dictation-shell__mode {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #126fe4;
  font-size: 12px;
  font-weight: 850;
}

.dictation-shell__prompt {
  display: grid;
  justify-items: center;
  gap: 18px;
  padding: 26px 20px 0;
  text-align: center;
}

.dictation-shell__prompt p {
  margin: 0;
  color: #536781;
  font-size: 16px;
  font-weight: 650;
}

.dictation-shell__prompt button {
  display: inline-flex;
  min-height: 42px;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  color: #76869d;
  font-size: 13px;
}

.dictation-shell__prompt button strong {
  margin-left: 5px;
  color: #126fe4;
}

.dictation-key {
  display: inline-flex;
  min-width: 52px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border: 1px solid #cad8ea;
  border-bottom-width: 2px;
  border-radius: 7px;
  background: #fff;
  color: #345272;
  padding: 0 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 750;
}

.dictation-stage-chip {
  display: flex;
  justify-content: center;
  margin: 0 auto;
  padding: 0;
}

.dictation-stage-chip strong {
  color: #126fe4;
  font-size: clamp(24px, 2vw, 32px);
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.03em;
  text-align: center;
}

.dictation-shell :deep(.practice-stage) {
  min-height: 300px;
  overflow: visible;
  padding-top: 124px;
  padding-bottom: 32px;
}

.dictation-shell :deep(.practice-word-grid) {
  max-width: 1080px;
  overflow: visible;
  padding: 0 24px;
}

.dictation-shell :deep(.answer-showcase),
.dictation-shell :deep(.answer-words) {
  overflow: visible;
}

.dictation-shell :deep(.answer-grammar-tooltip) {
  z-index: 160;
}

.dictation-shell :deep(footer) {
  border-top: 1px solid #e5edf7;
  padding-top: 16px;
}

.dictation-success {
  display: grid;
  justify-items: center;
  gap: 18px;
  margin-top: 8px;
}

.dictation-success > span {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #21895f;
  font-size: 15px;
  font-weight: 800;
}

.dictation-success > span svg {
  font-size: 20px;
}

.dictation-success > div {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}

.dictation-success button {
  display: inline-flex;
  height: 42px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 9px;
  padding: 0 16px;
  font-size: 14px;
  font-weight: 800;
}

.dictation-success__secondary {
  border: 1px solid #cbd9ea;
  background: #fff;
  color: #47627f;
}

.dictation-success__primary {
  border: 1px solid #126fe4;
  background: #126fe4;
  color: #fff;
}

@media (max-width: 720px) {
  .dictation-hero {
    width: min(100%, calc(100% - 32px));
    padding: 62px 0 56px;
  }

  .dictation-hero__intro h1 {
    font-size: clamp(34px, 11vw, 48px);
  }

  .dictation-shell__header {
    flex-direction: column;
  }
}
</style>
