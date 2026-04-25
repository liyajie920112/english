<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { ref } from 'vue';
interface AnswerCardItem {
  word: string;
  punctuation: string;
  phonetic: string;
  pos: string;
  meaning: string;
  underlineColor: string;
}

const props = defineProps<{
  items: AnswerCardItem[];
  chineseText: string;
  overallPhonetic?: string;
  phoneticMode: 'us' | 'uk';
  variant?: 'inline' | 'preview';
}>();

const emit = defineEmits<{
  (e: 'replay'): void;
}>();

const replayButtonRef = ref<HTMLButtonElement | null>(null);

function formatPhonetic(value: string) {
  const text = value.trim();
  if (!text) return '\u00A0';
  if (text.startsWith('/') && text.endsWith('/')) return text;
  return `/${text}/`;
}

function getReplayAnchorRect() {
  return replayButtonRef.value?.getBoundingClientRect() ?? null;
}

defineExpose({
  getReplayAnchorRect,
});
</script>

<template>
  <section :class="['answer-showcase', { preview: props.variant === 'preview', inline: props.variant === 'inline' }]">
    <div class="answer-words">
      <article
        v-for="(token, idx) in props.items"
        :key="`${token.word}-${idx}`"
        class="answer-word-card"
      >
        <p class="answer-phonetic" :class="{ empty: !token.phonetic }">{{ formatPhonetic(token.phonetic) }}</p>
        <p class="answer-word-line">
          <span>{{ token.word }}</span>
          <span v-if="token.punctuation">{{ token.punctuation }}</span>
        </p>
        <span class="answer-word-underline" :style="{ backgroundColor: token.underlineColor }" />
        <span class="answer-pos" :class="{ empty: !token.pos }">{{ token.pos || '\u00A0' }}</span>
        <p class="answer-meaning" :class="{ empty: !token.meaning }">{{ token.meaning || '\u00A0' }}</p>
      </article>
      <button
        ref="replayButtonRef"
        type="button"
        class="answer-replay-inline-btn"
        title="朗读整句"
        @click="emit('replay')"
      >
        <Icon icon="solar:volume-loud-linear" class="text-[14px]" />
      </button>
    </div>
    <div v-if="props.chineseText" class="answer-bottom">
      <p class="answer-chinese">{{ props.chineseText }}</p>
    </div>
  </section>
</template>

<style scoped>
.answer-showcase {
  width: 100%;
  border-radius: 20px;
  background:
    radial-gradient(circle at 12% 10%, rgba(247, 134, 49, 0.12), transparent 28%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.92) 0%, rgba(248, 250, 252, 0.94) 100%);
  border: 1px solid rgba(216, 223, 234, 0.8);
  padding: 14px 16px 13px;
  display: grid;
  gap: 10px;
  box-shadow:
    0 24px 50px rgba(15, 23, 42, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.75);
  backdrop-filter: blur(18px);
}

.answer-showcase.preview {
  border-radius: 18px;
  padding: 12px 14px 11px;
  gap: 8px;
}

.answer-showcase.inline {
  border-radius: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
  padding: 8px 0 0;
}

.answer-words {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px 12px;
  position: relative;
  width: fit-content;
  max-width: 100%;
  margin-inline: auto;
  padding-right: 34px;
}

.answer-word-card {
  min-width: 72px;
  display: grid;
  justify-items: center;
  align-content: start;
  grid-template-rows:
    minmax(24px, auto)
    minmax(40px, auto)
    4px
    minmax(26px, auto)
    minmax(20px, auto);
  gap: 5px;
}

.answer-showcase.preview .answer-word-card {
  min-width: 56px;
  grid-template-rows:
    minmax(20px, auto)
    minmax(28px, auto)
    3px
    minmax(22px, auto)
    minmax(16px, auto);
  gap: 4px;
}

.answer-showcase.inline .answer-word-card {
  min-width: 68px;
  grid-template-rows:
    minmax(22px, auto)
    minmax(34px, auto)
    4px
    minmax(24px, auto)
    minmax(18px, auto);
}

.answer-phonetic {
  margin: 0;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(241, 245, 249, 0.92);
  color: #64748b;
  font-size: clamp(11px, 1vw, 15px);
  line-height: 1;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8);
  min-height: calc(1em + 6px);
}

.answer-phonetic.empty {
  opacity: 0;
}

.answer-word-line {
  margin: 0;
  font-size: clamp(22px, 2.6vw, 38px);
  font-weight: 700;
  color: #0f172a;
  line-height: 1.02;
  letter-spacing: -0.01em;
}

.answer-showcase.preview .answer-word-line {
  font-size: clamp(16px, 1.7vw, 24px);
}

.answer-showcase.inline .answer-word-line {
  font-size: clamp(20px, 2.3vw, 32px);
  color: var(--color-primary);
}

.answer-word-underline {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  min-width: 46px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
}

.answer-showcase.preview .answer-word-underline {
  height: 3px;
  min-width: 34px;
}

.answer-showcase.inline .answer-word-underline {
  box-shadow: none;
}

.answer-pos {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #d8dee8;
  border-radius: 999px;
  min-height: 26px;
  padding: 0 8px;
  color: #4b5563;
  background: rgba(248, 250, 252, 0.92);
  font-size: clamp(11px, 1vw, 14px);
  font-weight: 600;
  min-width: 3.5em;
}

.answer-pos.empty {
  opacity: 0;
}

.answer-meaning {
  margin: 0;
  color: #475569;
  font-size: clamp(12px, 1.2vw, 18px);
  font-weight: 600;
  min-height: 1em;
}

.answer-meaning.empty {
  opacity: 0;
}

.answer-showcase.preview .answer-meaning,
.answer-showcase.preview .answer-chinese {
  font-size: clamp(11px, 0.95vw, 14px);
}

.answer-showcase.preview .answer-pos,
.answer-showcase.preview .answer-phonetic {
  font-size: clamp(10px, 0.85vw, 12px);
  min-height: 22px;
}

.answer-showcase.preview .answer-bottom {
  padding-top: 0;
}

.answer-showcase.inline .answer-bottom {
  padding-top: 4px;
}

.answer-showcase.inline .answer-meaning {
  color: color-mix(in srgb, var(--color-primary) 72%, var(--color-base-content));
  font-size: clamp(11px, 0.95vw, 15px);
  font-weight: 500;
}

.answer-showcase.inline .answer-pos {
  font-size: clamp(10px, 0.82vw, 12px);
  min-height: 22px;
  padding: 0 7px;
}

.answer-showcase.inline .answer-chinese {
  color: var(--color-primary);
  font-size: clamp(17px, 1.4vw, 22px);
  font-weight: 600;
}

.answer-showcase.preview .answer-replay-btn {
  width: 26px;
  height: 26px;
}

.answer-replay-inline-btn {
  position: absolute;
  top: 28px;
  right: 0;
  border: 1px solid color-mix(in srgb, var(--accent) 18%, #d6dbea);
  background: color-mix(in srgb, var(--accent) 8%, #f8fafc);
  color: var(--accent-strong);
  border-radius: 999px;
  width: 28px;
  height: 28px;
  display: inline-grid;
  place-items: center;
  cursor: pointer;
  transition:
    transform 0.16s ease,
    border-color 0.16s ease,
    background-color 0.16s ease,
    color 0.16s ease;
}

.answer-replay-inline-btn:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--accent) 40%, #fff);
  background: color-mix(in srgb, var(--accent) 14%, #fff);
  color: var(--accent);
}

.answer-bottom {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding-top: 2px;
}

.answer-chinese {
  margin: 0;
  text-align: center;
  color: #475569;
  font-size: clamp(14px, 1.2vw, 18px);
  font-weight: 500;
}

.answer-replay-btn {
  border: 1px solid #d6dbea;
  background: #f8fafc;
  color: #4b5563;
  border-radius: 999px;
  width: 30px;
  height: 30px;
  display: inline-grid;
  place-items: center;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.answer-replay-btn:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--accent) 32%, #fff);
  color: var(--accent-strong);
}

:global(:root[data-theme='dark']) .answer-showcase {
  background:
    radial-gradient(circle at 12% 10%, rgba(247, 134, 49, 0.16), transparent 28%),
    linear-gradient(180deg, rgba(44, 37, 31, 0.95) 0%, rgba(35, 30, 25, 0.96) 100%);
  border-color: color-mix(in srgb, var(--color-base-content) 16%, transparent);
  box-shadow:
    0 24px 54px rgba(0, 0, 0, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.03);
}

:global(:root[data-theme='dark']) .dialect-btn,
:global(:root[data-theme='dark']) .answer-replay-btn,
:global(:root[data-theme='dark']) .answer-replay-inline-btn,
:global(:root[data-theme='dark']) .answer-pos,
:global(:root[data-theme='dark']) .answer-phonetic {
  background: color-mix(in srgb, var(--color-base-200) 88%, #000000 12%);
  border-color: color-mix(in srgb, var(--color-base-content) 20%, transparent);
  color: var(--color-base-content);
}

:global(:root[data-theme='dark']) .dialect-btn.active {
  background: color-mix(in srgb, var(--color-primary) 24%, var(--color-base-100));
  border-color: color-mix(in srgb, var(--color-primary) 46%, transparent);
  color: color-mix(in srgb, var(--color-primary) 82%, #ffffff 18%);
}

:global(:root[data-theme='dark']) .answer-word-line {
  color: var(--color-base-content);
}

:global(:root[data-theme='dark']) .answer-showcase.inline .answer-word-line {
  color: var(--color-primary);
}

:global(:root[data-theme='dark']) .answer-meaning {
  color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
}

:global(:root[data-theme='dark']) .answer-showcase.inline .answer-meaning {
  color: color-mix(in srgb, var(--color-primary) 78%, white);
}

:global(:root[data-theme='dark']) .answer-chinese {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

:global(:root[data-theme='dark']) .answer-showcase.inline .answer-chinese {
  color: var(--color-primary);
}

:global(:root[data-theme='dark']) .answer-word-underline {
  box-shadow: none;
}

@media (max-width: 900px) {
  .answer-showcase {
    padding: 12px 12px 11px;
    border-radius: 18px;
  }

  .answer-words {
    gap: 10px 12px;
    padding-right: 28px;
  }

  .answer-word-card {
    min-width: 62px;
  }

  .answer-replay-inline-btn {
    top: 22px;
    width: 24px;
    height: 24px;
  }

  .answer-bottom {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
