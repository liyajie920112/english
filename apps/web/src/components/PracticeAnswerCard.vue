<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, ref } from 'vue';
import type { CSSProperties } from 'vue';
import type { GrammarUnit } from '../api/types';
import type { PracticeAnswerDisplayStyle } from '../composables/usePracticeSettings';
import { resolveGrammarRoleName, resolveGrammarRoleStyle } from '../config/linguistics';

interface AnswerCardItem {
  word: string;
  punctuation: string;
  phonetic: string;
  pos: string;
  meaning: string;
  underlineColor: string;
}

interface AnswerTokenSegment {
  id: string;
  text: string;
  unit: GrammarUnit | null;
  roleName?: string;
  description?: string;
  style?: CSSProperties;
  firstInToken?: boolean;
  lastInToken?: boolean;
}

interface AnswerTokenView extends AnswerCardItem {
  segments: AnswerTokenSegment[];
}

interface AnswerGroup {
  id: string;
  items: AnswerTokenView[];
  unit: GrammarUnit | null;
  roleName?: string;
  description?: string;
  style?: CSSProperties;
}

interface GrammarRange {
  start: number;
  end: number;
  unit: GrammarUnit;
  priority: number;
  length: number;
}

interface PreviewGrammarGroup {
  id: string;
  roleName: string;
  text: string;
  chineseText: string;
  style?: CSSProperties;
}

const props = defineProps<{
  items: AnswerCardItem[];
  chineseText: string;
  overallPhonetic?: string;
  phoneticMode: 'us' | 'uk';
  variant?: 'inline' | 'preview';
  sentenceText?: string;
  grammarUnits?: GrammarUnit[];
  displayStyle?: PracticeAnswerDisplayStyle;
}>();

const emit = defineEmits<{
  (e: 'replay'): void;
}>();

const replayButtonRef = ref<HTMLButtonElement | null>(null);
const activeGrammarGroupId = ref<string | null>(null);
const showPreviewGrammar = computed(() => false);
const answerGroups = computed<AnswerGroup[]>(() =>
  buildAnswerGroups(displayItems.value, props.sentenceText || '', displayGrammarUnits.value),
);
const previewGrammarGroups = computed<PreviewGrammarGroup[]>(() =>
  buildPreviewGrammarGroups(props.sentenceText || '', props.grammarUnits || [], displayItems.value),
);
const displayStyle = computed(() => props.displayStyle || 'standard');
const displayItems = computed(() => {
  if (displayStyle.value === 'compact') {
    return props.items.map((item) => ({ ...item, phonetic: '', pos: '', meaning: '' }));
  }
  if (displayStyle.value === 'standard') {
    return props.items.map((item) => ({ ...item, meaning: '' }));
  }
  return props.items;
});
const displayGrammarUnits = computed(() => (displayStyle.value === 'detailed' ? props.grammarUnits || [] : []));

function formatPhonetic(value: string) {
  const text = value.trim();
  if (!text) return '\u00A0';
  if (text.startsWith('/') && text.endsWith('/')) return text;
  return `/${text}/`;
}

function getReplayAnchorRect() {
  return replayButtonRef.value?.getBoundingClientRect() ?? null;
}

function buildAnswerGroups(items: AnswerCardItem[], sentenceText: string, grammarUnits: GrammarUnit[]) {
  const plainGroup: AnswerGroup[] = [{ id: 'plain-all', items: toPlainTokenViews(items), unit: null }];
  if (props.variant !== 'inline' || !sentenceText.trim() || !grammarUnits.length || !items.length) return plainGroup;

  const tokenRanges = buildTokenRanges(sentenceText, items);
  if (tokenRanges.length !== items.length) return plainGroup;

  const grammarRanges = buildGrammarRanges(sentenceText, grammarUnits);
  if (!grammarRanges.length) return plainGroup;

  const groups: AnswerGroup[] = [];

  tokenRanges.forEach((tokenRange, index) => {
    const segments = buildTokenSegments(items[index], tokenRange, grammarRanges, index);
    const tokenView = { ...items[index], segments };
    const range = segments.length
      ? undefined
      : grammarRanges.find((item) => tokenRange.start >= item.start && tokenRange.end <= item.end);
    const currentKey = range?.unit.id || range?.unit.role || null;
    const previous = groups[groups.length - 1];
    const previousKey = previous?.unit?.id || previous?.unit?.role || null;

    if (previous && previousKey === currentKey) {
      previous.items.push(tokenView);
      return;
    }

    if (!range) {
      groups.push({ id: `plain-${index}`, items: [tokenView], unit: null });
      return;
    }

    const roleName = resolveGrammarRoleName(range.unit.role) || '语法结构';
    const description = [range.unit.chineseText, range.unit.explanation].filter(Boolean).join(' · ');
    groups.push({
      id: range.unit.id || `grammar-${index}`,
      items: [tokenView],
      unit: range.unit,
      roleName,
      description,
      style: grammarStyle(range.unit.role),
    });
  });

  return groups;
}

function toPlainTokenViews(items: AnswerCardItem[]): AnswerTokenView[] {
  return items.map((item) => ({ ...item, segments: [] }));
}

function buildTokenRanges(sentenceText: string, items: AnswerCardItem[]) {
  const ranges: Array<{ start: number; end: number }> = [];
  let cursor = 0;

  for (const item of items) {
    const token = item.word;
    const index = sentenceText.toLowerCase().indexOf(token.toLowerCase(), cursor);
    if (index < 0) return [];
    ranges.push({ start: index, end: index + token.length });
    cursor = index + token.length + (item.punctuation?.length || 0);
  }

  return ranges;
}

function buildGrammarRanges(sentenceText: string, grammarUnits: GrammarUnit[]) {
  const ranges: GrammarRange[] = [];
  const occurrenceCursorByText = new Map<string, number>();

  for (const unit of [...grammarUnits].filter((item) => item.text?.trim()).sort((a, b) => a.order - b.order)) {
    const key = normalizeGrammarMatchKey(unit.text);
    const match = findFlexibleRange(sentenceText, unit.text, occurrenceCursorByText.get(key) || 0);
    if (!match || match.end <= match.start) continue;
    ranges.push({
      ...match,
      unit,
      priority: grammarRangePriority(unit.role),
      length: match.end - match.start,
    });
    occurrenceCursorByText.set(key, match.end);
  }

  return ranges.sort((a, b) => b.priority - a.priority || b.length - a.length || a.unit.order - b.unit.order);
}

function findFlexibleRange(source: string, needle: string, start: number) {
  const rawNeedle = needle.trim();
  if (!rawNeedle) return null;

  const normalizedSource = normalizeApostrophes(source).toLowerCase();
  const normalizedNeedle = normalizeApostrophes(rawNeedle).toLowerCase();
  const directIndex = normalizedSource.indexOf(normalizedNeedle, start);
  if (directIndex >= 0) {
    return { start: directIndex, end: directIndex + rawNeedle.length };
  }

  const pattern = normalizeApostrophes(rawNeedle)
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  const match = new RegExp(pattern, 'i').exec(normalizeApostrophes(source.slice(start)));
  if (!match?.[0]) return null;
  const rangeStart = start + match.index;
  return { start: rangeStart, end: rangeStart + match[0].length };
}

function buildTokenSegments(
  item: AnswerCardItem,
  tokenRange: { start: number; end: number },
  grammarRanges: GrammarRange[],
  tokenIndex: number,
) {
  const candidates = grammarRanges
    .filter(
      (range) =>
        range.start >= tokenRange.start &&
        range.end <= tokenRange.end &&
        !(range.start === tokenRange.start && range.end === tokenRange.end),
    )
    .sort((a, b) => a.start - b.start || b.priority - a.priority || b.length - a.length || a.unit.order - b.unit.order);

  if (!candidates.length) return [];

  const segments: AnswerTokenSegment[] = [];
  let cursor = tokenRange.start;
  let grammarSegmentCount = 0;

  for (const range of candidates) {
    if (range.start < cursor || range.end <= range.start) continue;
    if (range.start > cursor) {
      segments.push(createPlainTokenSegment(item, tokenRange, cursor, range.start, tokenIndex, segments.length));
    }
    segments.push(createGrammarTokenSegment(item, tokenRange, range, tokenIndex, segments.length));
    grammarSegmentCount += 1;
    cursor = range.end;
  }

  if (!grammarSegmentCount) return [];

  if (cursor < tokenRange.end) {
    segments.push(createPlainTokenSegment(item, tokenRange, cursor, tokenRange.end, tokenIndex, segments.length));
  }

  const visibleSegments = segments.filter((segment) => segment.text);
  const grammarSegments = visibleSegments.filter((segment) => segment.unit);
  if (grammarSegments[0]) grammarSegments[0].firstInToken = true;
  if (grammarSegments[grammarSegments.length - 1]) grammarSegments[grammarSegments.length - 1].lastInToken = true;

  return visibleSegments;
}

function createPlainTokenSegment(
  item: AnswerCardItem,
  tokenRange: { start: number; end: number },
  start: number,
  end: number,
  tokenIndex: number,
  segmentIndex: number,
): AnswerTokenSegment {
  return {
    id: `plain-segment-${tokenIndex}-${segmentIndex}`,
    text: item.word.slice(start - tokenRange.start, end - tokenRange.start),
    unit: null,
  };
}

function createGrammarTokenSegment(
  item: AnswerCardItem,
  tokenRange: { start: number; end: number },
  range: GrammarRange,
  tokenIndex: number,
  segmentIndex: number,
): AnswerTokenSegment {
  const roleName = resolveGrammarRoleName(range.unit.role) || '语法结构';
  const description = [range.unit.chineseText, range.unit.explanation].filter(Boolean).join(' · ');
  return {
    id: range.unit.id || `grammar-segment-${tokenIndex}-${segmentIndex}`,
    text: item.word.slice(range.start - tokenRange.start, range.end - tokenRange.start),
    unit: range.unit,
    roleName,
    description,
    style: grammarStyle(range.unit.role),
  };
}

function grammarStyle(role: GrammarUnit['role']): CSSProperties {
  const style = resolveGrammarRoleStyle(role);
  return {
    '--grammar-bg': style.background,
    '--grammar-border': style.border,
    '--grammar-text': style.text,
    '--grammar-accent': style.accent,
  } as CSSProperties;
}

function normalizeGrammarMatchKey(value: string) {
  return value
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.,!?;:，。！？；：]+$/g, '')
    .toLowerCase();
}

function normalizeApostrophes(value: string) {
  return value.replace(/[’‘]/g, "'");
}

function grammarRangePriority(role: GrammarUnit['role']) {
  if (role === 'clause' || role === 'other') return 0;
  return 1;
}

function toggleGrammarGroup(id: string) {
  activeGrammarGroupId.value = activeGrammarGroupId.value === id ? null : id;
}

function buildPreviewGrammarGroups(sentenceText: string, grammarUnits: GrammarUnit[], items: AnswerCardItem[]) {
  const cleanSentence = sentenceText.trim();
  if (!cleanSentence || !grammarUnits.length) {
    return [
      {
        id: 'preview-fallback',
        roleName: '整句',
        text: items.map((item) => `${item.word}${item.punctuation || ''}`).join(' ').trim(),
        chineseText: props.chineseText || '',
      },
    ];
  }

  const sentenceCanonical = normalizeGrammarMatchKey(cleanSentence);
  const ranges = buildGrammarRanges(cleanSentence, grammarUnits)
    .filter((range) => {
      const unitText = normalizeGrammarMatchKey(range.unit.text || '');
      if (!unitText || unitText === sentenceCanonical) return false;
      return !['sentence', 'clause', 'other'].includes(range.unit.role);
    })
    .sort((a, b) => a.start - b.start || b.length - a.length || a.unit.order - b.unit.order);

  const selected: GrammarRange[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start < cursor) continue;
    selected.push(range);
    cursor = range.end;
  }

  if (!selected.length) {
    return [
      {
        id: 'preview-fallback-sentence',
        roleName: '整句',
        text: cleanSentence,
        chineseText: props.chineseText || '',
      },
    ];
  }

  return selected.map((range, idx) => ({
    id: range.unit.id || `preview-grammar-${idx}`,
    roleName: resolveGrammarRoleName(range.unit.role) || '语法',
    text: cleanSentence.slice(range.start, range.end).trim() || range.unit.text || '',
    chineseText: (range.unit.chineseText || '').trim(),
    style: grammarStyle(range.unit.role),
  }));
}

defineExpose({
  getReplayAnchorRect,
});
</script>

<template>
  <section :class="['answer-showcase', `style-${displayStyle}`, { preview: props.variant === 'preview', inline: props.variant === 'inline' }]">
    <div v-if="props.chineseText && !showPreviewGrammar" class="answer-bottom answer-bottom--top">
      <p class="answer-chinese">{{ props.chineseText }}</p>
    </div>
    <div class="answer-words">
      <template v-if="showPreviewGrammar">
        <div v-for="group in previewGrammarGroups" :key="group.id" class="answer-preview-block" :style="group.style">
          <span class="answer-preview-role">{{ group.roleName }}</span>
          <p class="answer-preview-en">{{ group.text }}</p>
          <span class="answer-preview-underline" />
          <p class="answer-preview-translation">{{ group.chineseText }}</p>
        </div>
      </template>
      <template v-else>
      <div
        v-for="group in answerGroups"
        :key="group.id"
        class="answer-grammar-group"
        :class="{ highlighted: !!group.unit, active: activeGrammarGroupId === group.id }"
        :style="group.style"
        :tabindex="group.unit ? 0 : undefined"
        @click="group.unit && toggleGrammarGroup(group.id)"
        @keydown.enter.prevent="group.unit && toggleGrammarGroup(group.id)"
        @keydown.space.prevent="group.unit && toggleGrammarGroup(group.id)"
      >
        <article
          v-for="(token, idx) in group.items"
          :key="`${group.id}-${token.word}-${idx}`"
          class="answer-word-card"
        >
          <p class="answer-phonetic" :class="{ empty: !token.phonetic }">{{ formatPhonetic(token.phonetic) }}</p>
          <p class="answer-word-line" :class="{ segmented: token.segments.length }">
            <template v-if="token.segments.length">
              <span
                v-for="segment in token.segments"
                :key="segment.id"
                class="answer-word-segment"
                :class="{
                  highlighted: !!segment.unit,
                  active: activeGrammarGroupId === segment.id,
                  first: segment.firstInToken,
                  last: segment.lastInToken,
                }"
                :style="segment.style"
                :tabindex="segment.unit ? 0 : undefined"
                @click.stop="segment.unit && toggleGrammarGroup(segment.id)"
                @keydown.enter.stop.prevent="segment.unit && toggleGrammarGroup(segment.id)"
                @keydown.space.stop.prevent="segment.unit && toggleGrammarGroup(segment.id)"
              >
                {{ segment.text }}
                <span v-if="segment.unit" class="answer-grammar-tooltip segment-tooltip">
                  <strong>{{ segment.roleName }}</strong>
                  <span v-if="segment.description">{{ segment.description }}</span>
                </span>
              </span>
              <span v-if="token.punctuation" class="answer-word-punctuation">{{ token.punctuation }}</span>
            </template>
            <template v-else>
              <span>{{ token.word }}</span>
              <span v-if="token.punctuation">{{ token.punctuation }}</span>
            </template>
          </p>
          <span class="answer-word-underline" :style="{ backgroundColor: token.underlineColor }" />
          <span class="answer-pos" :class="{ empty: !token.pos }">{{ token.pos || '\u00A0' }}</span>
          <p class="answer-meaning" :class="{ empty: !token.meaning }">{{ token.meaning || '\u00A0' }}</p>
        </article>
        <span v-if="group.unit" class="answer-grammar-tooltip">
          <strong>{{ group.roleName }}</strong>
          <span v-if="group.description">{{ group.description }}</span>
        </span>
      </div>
      </template>
      <button
        v-if="!showPreviewGrammar"
        ref="replayButtonRef"
        type="button"
        class="answer-replay-inline-btn"
        title="朗读整句"
        @click="emit('replay')"
      >
        <Icon icon="solar:volume-loud-linear" class="text-[14px]" />
      </button>
    </div>
    <div v-if="showPreviewGrammar" class="answer-preview-footer">
      <span class="answer-preview-footer__left">
        <Icon icon="solar:hamburger-menu-linear" />
        Switch to Text
      </span>
      <span class="answer-preview-footer__right">⌘ + A 或 ESC</span>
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
  width: fit-content;
  max-width: 100%;
  border-radius: 26px;
  padding: 16px 18px 12px;
  gap: 12px;
  background: #ffffff;
  border-color: #e7ecf4;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);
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
  align-items: flex-start;
  gap: 16px 12px;
  position: relative;
  width: fit-content;
  max-width: 100%;
  margin-inline: auto;
  padding-right: 34px;
}

.answer-showcase.preview .answer-words {
  justify-content: center;
  align-items: flex-end;
  flex-wrap: wrap;
  width: 100%;
  gap: 12px 10px;
  overflow: visible;
  padding-right: 0;
}

.answer-preview-block {
  display: grid;
  justify-items: center;
  align-content: start;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  flex: 1 1 220px;
}

.answer-preview-role {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  min-height: 23px;
  padding: 0 9px;
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  color: #fff;
  background: var(--grammar-accent);
  box-shadow: 0 4px 10px color-mix(in srgb, var(--grammar-accent) 26%, transparent);
  white-space: nowrap;
}

.answer-preview-en {
  margin: 0;
  font-size: 24px;
  font-weight: 800;
  line-height: 1.18;
  letter-spacing: -0.03em;
  color: #0f172a;
  white-space: normal;
  word-break: break-word;
  text-align: center;
}

.answer-preview-underline {
  width: 100%;
  min-width: 62px;
  height: 3px;
  border-radius: 999px;
  background: var(--grammar-accent);
}

.answer-preview-translation {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: #4b5563;
  white-space: normal;
  word-break: break-word;
  text-align: center;
}

.answer-preview-footer {
  border-top: 1px solid #e5e7eb;
  padding-top: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #94a3b8;
  font-size: 13px;
  font-weight: 500;
}

.answer-preview-footer__left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.answer-preview-footer__left svg {
  width: 16px;
  height: 16px;
}

.answer-preview-footer__right {
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
}

.answer-grammar-group {
  display: contents;
}

.answer-grammar-group.highlighted {
  position: relative;
  display: inline-flex;
  align-items: flex-start;
  flex-wrap: nowrap;
  justify-content: center;
  gap: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  padding: 0 2px;
  cursor: pointer;
  transition: transform 0.16s ease;
}

.answer-grammar-group.highlighted::before {
  content: '';
  position: absolute;
  left: 2px;
  right: 2px;
  top: 27px;
  height: 42px;
  z-index: 0;
  border-radius: 12px;
  background: var(--grammar-bg);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--grammar-border) 60%, transparent);
  transition:
    background-color 0.16s ease,
    box-shadow 0.16s ease;
}

.answer-grammar-group.highlighted:hover,
.answer-grammar-group.highlighted:focus-visible,
.answer-grammar-group.highlighted.active {
  transform: translateY(-1px);
  outline: none;
}

.answer-grammar-tooltip {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 9px);
  z-index: 8;
  display: grid;
  min-width: 150px;
  max-width: min(280px, 72vw);
  gap: 4px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 10%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--color-base-100) 94%, white);
  color: var(--color-base-content);
  padding: 9px 10px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.45;
  text-align: left;
  box-shadow: 0 14px 32px color-mix(in srgb, var(--color-base-content) 14%, transparent);
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, 4px);
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}

.answer-grammar-tooltip strong {
  color: var(--grammar-text);
  font-size: 12px;
}

.answer-grammar-group.highlighted:hover .answer-grammar-tooltip,
.answer-grammar-group.highlighted:focus-visible .answer-grammar-tooltip,
.answer-grammar-group.highlighted.active .answer-grammar-tooltip {
  opacity: 1;
  transform: translate(-50%, 0);
}

.answer-word-card {
  min-width: max-content;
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
  min-width: max-content;
  grid-template-rows:
    minmax(22px, auto)
    minmax(42px, auto)
    4px
    minmax(24px, auto)
    minmax(18px, auto);
}

.answer-grammar-group.highlighted .answer-word-card {
  min-width: 0;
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
  min-height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  padding: 4px 14px 6px;
  font-size: clamp(20px, 2.3vw, 32px);
  font-weight: 800;
  color: color-mix(in srgb, var(--color-base-content) 94%, #0f172a);
  letter-spacing: -0.035em;
}

.answer-showcase.inline .answer-word-line.segmented {
  gap: 0;
  overflow: visible;
  padding: 0;
  background: transparent;
}

.answer-grammar-group.highlighted .answer-word-line {
  position: relative;
  z-index: 1;
  background: transparent;
  box-shadow: none;
}

.answer-grammar-group.highlighted:hover .answer-word-line,
.answer-grammar-group.highlighted:focus-visible .answer-word-line,
.answer-grammar-group.highlighted.active .answer-word-line {
  background: transparent;
  box-shadow: none;
}

.answer-grammar-group.highlighted:hover::before,
.answer-grammar-group.highlighted:focus-visible::before,
.answer-grammar-group.highlighted.active::before {
  background: color-mix(in srgb, var(--grammar-bg) 82%, var(--grammar-text) 18%);
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--grammar-text) 26%, transparent),
    0 10px 22px color-mix(in srgb, var(--grammar-text) 12%, transparent);
}

.answer-word-segment {
  position: relative;
  display: inline-flex;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  padding: 4px 10px 6px;
}

.answer-word-segment.highlighted {
  background: var(--grammar-bg);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--grammar-border) 60%, transparent);
  cursor: pointer;
  transition:
    background-color 0.16s ease,
    box-shadow 0.16s ease;
}

.answer-word-segment.highlighted.first {
  border-top-left-radius: 11px;
  border-bottom-left-radius: 11px;
}

.answer-word-segment.highlighted.last {
  border-top-right-radius: 11px;
  border-bottom-right-radius: 11px;
}

.answer-word-segment.highlighted:hover,
.answer-word-segment.highlighted:focus-visible,
.answer-word-segment.highlighted.active {
  background: color-mix(in srgb, var(--grammar-bg) 82%, var(--grammar-text) 18%);
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--grammar-text) 26%, transparent),
    0 8px 18px color-mix(in srgb, var(--grammar-text) 12%, transparent);
  outline: none;
}

.answer-word-segment.highlighted:hover .segment-tooltip,
.answer-word-segment.highlighted:focus-visible .segment-tooltip,
.answer-word-segment.highlighted.active .segment-tooltip {
  opacity: 1;
  transform: translate(-50%, 0);
}

.answer-word-punctuation {
  display: inline-flex;
  min-height: 42px;
  align-items: center;
  padding-left: 1px;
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
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
  font-size: clamp(12px, 1vw, 16px);
  font-weight: 700;
}

.answer-showcase.inline .answer-pos {
  min-height: 23px;
  padding: 0 9px;
  border-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 82%, white 18%);
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
  font-size: clamp(11px, 0.9vw, 13px);
  font-weight: 700;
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

.answer-bottom--top {
  padding-top: 0;
  padding-bottom: 10px;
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
  color: color-mix(in srgb, var(--color-base-content) 92%, white);
}

:global(:root[data-theme='dark']) .answer-meaning {
  color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
}

:global(:root[data-theme='dark']) .answer-showcase.inline .answer-meaning {
  color: color-mix(in srgb, var(--color-base-content) 74%, transparent);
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

:global(:root[data-theme='dark']) .answer-grammar-group.highlighted {
  background: transparent;
}

:global(:root[data-theme='dark']) .answer-grammar-group.highlighted::before {
  background: color-mix(in srgb, var(--grammar-bg) 58%, var(--color-base-200));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--grammar-border) 72%, var(--color-base-content) 12%);
}

:global(:root[data-theme='dark']) .answer-grammar-group.highlighted:hover::before,
:global(:root[data-theme='dark']) .answer-grammar-group.highlighted:focus-visible::before,
:global(:root[data-theme='dark']) .answer-grammar-group.highlighted.active::before {
  background: color-mix(in srgb, var(--grammar-bg) 48%, var(--grammar-text) 22%);
}

:global(:root[data-theme='dark']) .answer-word-segment.highlighted {
  background: color-mix(in srgb, var(--grammar-bg) 58%, var(--color-base-200));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--grammar-border) 72%, var(--color-base-content) 12%);
}

:global(:root[data-theme='dark']) .answer-word-segment.highlighted:hover,
:global(:root[data-theme='dark']) .answer-word-segment.highlighted:focus-visible,
:global(:root[data-theme='dark']) .answer-word-segment.highlighted.active {
  background: color-mix(in srgb, var(--grammar-bg) 48%, var(--grammar-text) 22%);
}

:global(:root[data-theme='dark']) .answer-grammar-tooltip strong {
  color: color-mix(in srgb, var(--grammar-text) 74%, white);
}

:global(:root[data-theme='dark']) .answer-grammar-tooltip {
  background: color-mix(in srgb, var(--color-base-200) 90%, #000 10%);
  border-color: color-mix(in srgb, var(--color-base-content) 16%, transparent);
  box-shadow: 0 18px 36px rgba(0, 0, 0, 0.42);
}

@media (max-width: 900px) {
  .answer-showcase.preview {
    width: 100%;
  }

  .answer-showcase {
    padding: 12px 12px 11px;
    border-radius: 18px;
  }

  .answer-words {
    gap: 10px 8px;
    padding-right: 28px;
  }

  .answer-grammar-group.highlighted {
    gap: 0;
    padding: 0;
  }

  .answer-grammar-group.highlighted::before {
    left: 0;
    right: 0;
    top: 27px;
    height: 36px;
  }

  .answer-word-card {
    min-width: max-content;
  }

  .answer-showcase.inline .answer-word-line {
    min-height: 36px;
    padding: 3px 10px 5px;
    font-size: clamp(20px, 2.3vw, 32px);
  }

  .answer-showcase.inline .answer-word-line.segmented {
    padding: 0;
  }

  .answer-word-segment,
  .answer-word-punctuation {
    min-height: 36px;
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
