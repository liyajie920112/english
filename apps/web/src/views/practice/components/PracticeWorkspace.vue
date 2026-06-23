<script setup lang="ts">
import { ref, type PropType } from 'vue';
import type { GrammarUnit } from '../../../api/types';
import type { PracticeAnswerDisplayStyle } from '../../../composables/usePracticeSettings';
import PracticeAnswerCard from './PracticeAnswerCard.vue';
import PracticeFooterControls from './PracticeFooterControls.vue';
import WordInputRow from './WordInputRow.vue';

type AnswerItem = {
  word: string;
  punctuation: string;
  phonetic: string;
  pos: string;
  meaning: string;
  underlineColor: string;
};

const props = defineProps({
  hasContent: { type: Boolean, required: true },
  modelValue: { type: Array as PropType<string[]>, required: true },
  words: { type: Array as PropType<string[]>, required: true },
  activeIndex: { type: Number, required: true },
  wrongIndexes: { type: Array as PropType<number[]>, required: true },
  reviewAddedIndexes: { type: Array as PropType<number[]>, default: () => [] },
  readonlyIndexes: { type: Array as PropType<number[]>, required: true },
  correctionIndexes: { type: Array as PropType<number[]>, default: () => [] },
  inputEnabled: { type: Boolean, required: true },
  wrongShakeNonce: { type: Number, required: true },
  showInput: { type: Boolean, default: true },
  showInlineAnswer: { type: Boolean, default: false },
  answerPreviewVisible: { type: Boolean, default: false },
  answerItems: { type: Array as PropType<AnswerItem[]>, default: () => [] },
  answerChineseText: { type: String, default: '' },
  answerOverallPhonetic: { type: String, default: '' },
  phoneticMode: { type: String as PropType<'us' | 'uk'>, default: 'us' },
  answerSentenceText: { type: String, default: '' },
  answerGrammarUnits: { type: Array as PropType<GrammarUnit[]>, default: () => [] },
  answerDisplayStyle: { type: String as PropType<PracticeAnswerDisplayStyle>, default: 'standard' },
  hintText: { type: String, default: '' },
  showHint: { type: Boolean, default: false },
  emptyText: { type: String, default: '暂无练习内容。' },
  showPrev: { type: Boolean, default: false },
  showNext: { type: Boolean, default: false },
  showToggleAnswer: { type: Boolean, default: true },
  showSubmit: { type: Boolean, default: true },
});

const emit = defineEmits<{
  'update:modelValue': [value: string[]];
  inputWord: [index: number];
  submitWord: [index: number];
  spaceWord: [index: number];
  backspaceEmpty: [index: number];
  activateWord: [index: number];
  requestStart: [];
  prev: [];
  next: [];
  replay: [];
  toggleAnswer: [];
  submit: [];
}>();

const wordInputRef = ref<InstanceType<typeof WordInputRow> | null>(null);

function focusWord(index: number) {
  wordInputRef.value?.focusWord(index);
}

function focusWordWithOptions(index: number, options?: { select?: boolean; toEnd?: boolean }) {
  wordInputRef.value?.focusWordWithOptions(index, options);
}

defineExpose({ focusWord, focusWordWithOptions });
</script>

<template>
  <Transition name="answer-preview">
    <div v-if="answerPreviewVisible && hasContent" class="answer-preview-float">
      <PracticeAnswerCard
        variant="preview"
        :items="answerItems"
        :chinese-text="answerChineseText"
        :overall-phonetic="answerOverallPhonetic"
        :phonetic-mode="phoneticMode"
        :sentence-text="answerSentenceText"
        :grammar-units="answerGrammarUnits"
        :display-style="answerDisplayStyle"
        @replay="emit('replay')"
      />
    </div>
  </Transition>

  <section v-if="hasContent" class="practice-stage mt-1 gap-4 px-3 py-6 md:gap-5 md:px-5 md:py-8">
    <slot name="stage-actions"></slot>

    <p
      v-if="showHint && hintText"
      class="practice-hint max-w-4xl text-center text-lg font-semibold leading-8 text-base-content/70 md:text-[1.75rem]"
    >
      {{ hintText }}
    </p>

    <slot name="before-input"></slot>

    <WordInputRow
      v-if="showInput"
      ref="wordInputRef"
      :words="words"
      :model-value="modelValue"
      :active-index="activeIndex"
      :wrong-indexes="wrongIndexes"
      :review-added-indexes="reviewAddedIndexes"
      :readonly-indexes="readonlyIndexes"
      :correction-indexes="correctionIndexes"
      :enabled="inputEnabled"
      :wrong-shake-nonce="wrongShakeNonce"
      @update:model-value="emit('update:modelValue', $event)"
      @input-word="emit('inputWord', $event)"
      @submit-word="emit('submitWord', $event)"
      @space-word="emit('spaceWord', $event)"
      @backspace-empty="emit('backspaceEmpty', $event)"
      @activate-word="emit('activateWord', $event)"
      @request-start="emit('requestStart')"
    />

    <PracticeAnswerCard
      v-if="showInlineAnswer"
      variant="inline"
      :items="answerItems"
      :chinese-text="answerChineseText"
      :overall-phonetic="answerOverallPhonetic"
      :phonetic-mode="phoneticMode"
      :sentence-text="answerSentenceText"
      :grammar-units="answerGrammarUnits"
      :display-style="answerDisplayStyle"
      @replay="emit('replay')"
    />

    <slot name="after-answer"></slot>
  </section>

  <section v-else class="practice-stage justify-center px-4 py-8 md:px-5 md:py-10">
    <p class="text-lg text-base-content/60">{{ emptyText }}</p>
  </section>

  <slot name="after-stage"></slot>

  <PracticeFooterControls
    :show-prev="showPrev"
    :show-next="showNext"
    :show-toggle-answer="showToggleAnswer"
    :show-submit="showSubmit"
    :answer-visible="answerPreviewVisible"
    @prev="emit('prev')"
    @next="emit('next')"
    @replay="emit('replay')"
    @toggle-answer="emit('toggleAnswer')"
    @submit="emit('submit')"
  />
</template>

<style scoped>
.answer-preview-float {
  position: fixed;
  top: 16px;
  left: 50%;
  z-index: 44;
  width: fit-content;
  max-width: min(75vw, calc(100vw - 32px));
  transform: translateX(-50%);
}

.answer-preview-enter-active,
.answer-preview-leave-active {
  transition: transform 0.32s ease, opacity 0.32s ease;
}

.answer-preview-enter-from,
.answer-preview-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-110%);
}

.practice-stage {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  text-align: center;
}

@media (max-width: 768px) {
  .practice-stage {
    min-height: 0;
  }

  .answer-preview-float {
    width: min(680px, calc(100vw - 20px));
  }
}
</style>
