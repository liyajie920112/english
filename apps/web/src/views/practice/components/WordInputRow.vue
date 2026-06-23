<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';

const props = defineProps<{
  words: string[];
  modelValue: string[];
  activeIndex: number;
  wrongIndexes: number[];
  reviewAddedIndexes: number[];
  readonlyIndexes: number[];
  correctionIndexes: number[];
  enabled: boolean;
  wrongShakeNonce: number;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: string[]): void;
  (e: 'inputWord', index: number): void;
  (e: 'submitWord', index: number): void;
  (e: 'spaceWord', index: number): void;
  (e: 'backspaceEmpty', index: number): void;
  (e: 'activateWord', index: number): void;
  (e: 'requestStart'): void;
}>();

const hiddenInputRef = ref<HTMLInputElement | null>(null);
const isComposing = ref(false);
const currentDraft = ref('');
const replaceArmed = ref(false);

function moveHiddenCaretToEnd() {
  const input = hiddenInputRef.value;
  if (!input) return;
  const len = input.value.length;
  input.setSelectionRange(len, len);
}

function syncHiddenInputValue(value: string) {
  const input = hiddenInputRef.value;
  if (!input) return;
  if (input.value !== value) {
    input.value = value;
  }
  moveHiddenCaretToEnd();
}

function extractTrailingPunctuation(word: string) {
  const match = word.match(/[.,!?]+$/);
  return match ? match[0] : '';
}

function wordBase(word: string) {
  return word.replace(/[.,!?]+$/g, '');
}

function wordBaseLength(word: string) {
  return wordBase(word).length;
}

function displayWord(value: string | undefined) {
  return value && value.length > 0 ? value : '\u00A0';
}

function syncDraftFromActive() {
  if (props.activeIndex < 0) {
    currentDraft.value = '';
    return;
  }
  currentDraft.value = props.modelValue[props.activeIndex] || '';
}

function updateActiveWordValue(value: string) {
  if (!props.enabled || props.activeIndex < 0 || props.readonlyIndexes.includes(props.activeIndex)) return;
  const draft = [...props.modelValue];
  draft[props.activeIndex] = value;
  emit('update:modelValue', draft);
  emit('inputWord', props.activeIndex);
}

function findNextEditableIndex(startIndex: number, direction: 'prev' | 'next') {
  const step = direction === 'next' ? 1 : -1;
  let index = startIndex + step;
  while (index >= 0 && index < props.words.length) {
    if (!props.readonlyIndexes.includes(index)) {
      return index;
    }
    index += step;
  }
  return startIndex;
}

function focusWord(index: number) {
  nextTick(() => {
    currentDraft.value = props.modelValue[index] || '';
    const input = hiddenInputRef.value;
    if (!input) return;
    syncHiddenInputValue(currentDraft.value);
    input.focus({ preventScroll: true });
    requestAnimationFrame(() => moveHiddenCaretToEnd());
    setTimeout(() => {
      input.focus({ preventScroll: true });
      moveHiddenCaretToEnd();
    }, 0);
  });
}

function focusWordWithOptions(
  index: number,
  _options: { select?: boolean; toEnd?: boolean } = {},
) {
  focusWord(index);
}

function onHiddenInput(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  currentDraft.value = value;
  updateActiveWordValue(value);
  if (!isComposing.value) {
    nextTick(() => moveHiddenCaretToEnd());
  }
}

function onHiddenKeydown(event: KeyboardEvent) {
  if (!props.enabled) {
    if (event.key === 'Enter' && !event.isComposing && !isComposing.value) {
      event.preventDefault();
      emit('requestStart');
    } else if (
      event.key.length === 1 ||
      event.key === 'Backspace' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'Tab'
    ) {
      event.preventDefault();
    }
    return;
  }

  if (event.key === 'Tab') {
    event.preventDefault();
    return;
  }

  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    const prevIndex = findNextEditableIndex(props.activeIndex, 'prev');
    if (prevIndex !== props.activeIndex) {
      emit('activateWord', prevIndex);
      focusWord(prevIndex);
    }
    return;
  }

  if (event.key === 'ArrowRight') {
    event.preventDefault();
    const nextIndex = findNextEditableIndex(props.activeIndex, 'next');
    if (nextIndex !== props.activeIndex) {
      emit('activateWord', nextIndex);
      focusWord(nextIndex);
    }
    return;
  }

  if (event.key === 'Backspace' && currentDraft.value.length === 0) {
    event.preventDefault();
    emit('backspaceEmpty', props.activeIndex);
    return;
  }

  const isPrintableKey =
    event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
  if (props.readonlyIndexes.includes(props.activeIndex) && isPrintableKey) {
    event.preventDefault();
    return;
  }
  if (!isComposing.value && isPrintableKey) {
    moveHiddenCaretToEnd();
  }

  const shouldReplaceWrongWord =
    replaceArmed.value &&
    props.wrongIndexes.includes(props.activeIndex) &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    event.key.length === 1 &&
    !event.isComposing &&
    !isComposing.value;
  if (shouldReplaceWrongWord) {
    currentDraft.value = '';
    updateActiveWordValue('');
    syncHiddenInputValue('');
    replaceArmed.value = false;
  }

  if (event.key === ' ' || event.code === 'Space') {
    if (event.isComposing || isComposing.value) return;
    event.preventDefault();
    emit('spaceWord', props.activeIndex);
    setTimeout(() => moveHiddenCaretToEnd(), 0);
    return;
  }

  if (event.key === 'Enter') {
    if (event.isComposing || isComposing.value) return;
    event.preventDefault();
    emit('submitWord', props.activeIndex);
  }
}

function onCompositionStart() {
  isComposing.value = true;
  moveHiddenCaretToEnd();
}

function onCompositionEnd(event: CompositionEvent) {
  isComposing.value = false;
  const input = event.target as HTMLInputElement;
  const value = input?.value ?? '';
  currentDraft.value = value;
  updateActiveWordValue(value);
  syncHiddenInputValue(value);
}

function onHiddenBeforeInput(event: InputEvent) {
  if (isComposing.value) return;
  const type = event.inputType || '';
  if (type.startsWith('insert')) {
    moveHiddenCaretToEnd();
  }
}

function onWordMouseDown(index: number, event: MouseEvent) {
  event.preventDefault();
  if (!props.enabled) return;
  if (props.readonlyIndexes.includes(index)) return;
  emit('activateWord', index);
  focusWord(index);
}

function focusActiveWord() {
  if (props.activeIndex < 0) return;
  focusWord(props.activeIndex);
}

defineExpose({ focusWord, focusWordWithOptions });

watch(
  () => props.activeIndex,
  () => {
    syncDraftFromActive();
    replaceArmed.value = props.wrongIndexes.includes(props.activeIndex);
    focusActiveWord();
  },
  { immediate: true },
);

watch(
  () => props.wrongIndexes,
  () => {
    replaceArmed.value = props.wrongIndexes.includes(props.activeIndex);
  },
  { deep: true },
);

watch(
  () => props.modelValue[props.activeIndex],
  (value) => {
    const nextValue = value || '';
    if (nextValue !== currentDraft.value) {
      currentDraft.value = nextValue;
      if (!isComposing.value) {
        syncHiddenInputValue(nextValue);
      }
    }
    if (nextValue.length > 0) {
      replaceArmed.value = false;
    }
  },
);

onMounted(() => {
  syncDraftFromActive();
  focusActiveWord();
  setTimeout(() => focusActiveWord(), 0);
  setTimeout(() => focusActiveWord(), 120);
});
</script>

<template>
  <div class="practice-word-grid notranslate" translate="no" @click="focusActiveWord">
    <div
      v-for="(word, index) in words"
      :key="`${word}-${index}-${wrongIndexes.includes(index) ? wrongShakeNonce : 0}`"
      class="word-cell"
      @mousedown.stop="onWordMouseDown(index, $event)"
    >
      <span v-if="reviewAddedIndexes.includes(index)" class="word-review-status" role="status">
        已加入复习本
      </span>
      <div class="word-input-wrap">
        <span
          :style="{ width: `${Math.max(wordBaseLength(word), (modelValue[index] || '').trim().length, 2) + 1.8}ch` }"
          translate="no"
          :class="{
            'word-input': true,
            active: index === activeIndex,
            wrong: wrongIndexes.includes(index),
            correction: correctionIndexes.includes(index),
            readonly: readonlyIndexes.includes(index),
            shaking: wrongIndexes.includes(index),
          }"
        >
          {{ correctionIndexes.includes(index) ? wordBase(word) : displayWord(modelValue[index]) }}
        </span>
        <span v-if="extractTrailingPunctuation(word)" class="word-punctuation">
          {{ extractTrailingPunctuation(word) }}
        </span>
      </div>
    </div>
    <input
      ref="hiddenInputRef"
      class="hidden-editor-input notranslate"
      type="text"
      translate="no"
      autofocus
      autocomplete="off"
      @input="onHiddenInput"
      @beforeinput="onHiddenBeforeInput"
      @keydown="onHiddenKeydown"
      @compositionstart="onCompositionStart"
      @compositionend="onCompositionEnd"
    />
  </div>
</template>

<style scoped>
.practice-word-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 38px 10px;
  justify-content: center;
  max-width: 1280px;
}

.word-cell {
  position: relative;
  display: grid;
  justify-items: center;
  align-items: end;
}

.word-input-wrap {
  display: flex;
  align-items: flex-end;
  gap: 2px;
}

.word-input {
  appearance: none;
  border: 0;
  border-radius: 0 0 2px 2px;
  border-bottom: 2px solid color-mix(in srgb, var(--color-base-content) 55%, transparent);
  background: transparent;
  caret-color: transparent;
  text-align: center;
  line-height: 1.2;
  font-size: clamp(26px, 4vw, 50px);
  font-weight: 500;
  color: var(--accent);
  outline: none;
  padding: 4px 0 6px;
  transition: border-color 0.15s ease;
  display: inline-flex;
  justify-content: center;
  align-items: center;
  white-space: nowrap;
  box-sizing: border-box;
  height: calc(1.2em + 12px);
}

.word-input.active {
  border-bottom-color: var(--accent);
}

.word-input.wrong {
  border-bottom-color: #ef4444;
  color: #ef4444;
}

.word-input.correction {
  color: #22c55e;
}

.word-input.readonly {
  cursor: default;
  user-select: none;
  opacity: 0.78;
}

.word-input.shaking {
  animation: word-shake 0.34s ease;
}

.word-punctuation {
  font-size: clamp(26px, 4vw, 50px);
  line-height: 1;
  color: color-mix(in srgb, var(--color-base-content) 88%, transparent);
  user-select: none;
}

.word-review-status {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 7px);
  z-index: 2;
  transform: translateX(-50%);
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 999px;
  padding: 5px 9px;
  font-size: 11px;
  line-height: 1.1;
  font-weight: 800;
  color: #fff;
  background: linear-gradient(135deg, #ff7a59, #ef4444);
  box-shadow: 0 7px 18px rgba(239, 68, 68, 0.3);
  white-space: nowrap;
  pointer-events: none;
  animation: review-status-pop 0.24s ease-out;
}

.word-review-status::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 100%;
  width: 7px;
  height: 7px;
  background: #ef4444;
  transform: translate(-50%, -55%) rotate(45deg);
}

@keyframes review-status-pop {
  from {
    opacity: 0;
    transform: translate(-50%, 5px) scale(0.86);
  }

  to {
    opacity: 1;
    transform: translateX(-50%) scale(1);
  }
}

:global(:root[data-theme='dark']) .word-input {
  border-bottom-color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
}

:global(:root[data-theme='dark']) .word-punctuation {
  color: color-mix(in srgb, var(--color-base-content) 84%, transparent);
}

.hidden-editor-input {
  position: fixed;
  left: -9999px;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

@keyframes word-shake {
  0%,
  100% {
    transform: translateX(0);
  }

  20% {
    transform: translateX(-5px);
  }

  40% {
    transform: translateX(4px);
  }

  60% {
    transform: translateX(-3px);
  }

  80% {
    transform: translateX(2px);
  }
}

@media (max-width: 768px) {
  .practice-word-grid {
    gap: 10px 8px;
  }
}
</style>
