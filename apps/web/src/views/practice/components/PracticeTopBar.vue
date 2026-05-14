<template>
  <header class="flex h-[48px] items-center justify-between border-b border-base-300/80 px-3 md:h-[52px] md:px-5">
    <div class="flex min-w-0 items-center gap-3">
      <button class="btn btn-ghost btn-sm -ml-1 rounded-md shadow-none hover:bg-base-200/70 md:-ml-1.5" type="button" @click="$emit('open-exit')">
        <Icon icon="solar:alt-arrow-left-linear" class="text-lg" />
      </button>
      <div class="flex min-w-0 flex-wrap items-center gap-2.5">
        <strong class="truncate text-base font-black md:text-lg">{{ chapterTitle || 'Chapter' }}</strong>
        <span class="shrink-0 text-sm text-base-content/55">({{ currentIndex + 1 }} / {{ total }})</span>
      </div>
    </div>

    <div class="flex shrink-0 items-center gap-1.5 md:gap-2">
      <div
        class="inline-flex h-8 items-center gap-1.5 rounded-md border border-base-300/70 bg-base-100/86 px-2.5 text-sm font-semibold"
        :class="pageInactivePaused ? 'text-error border-error/35' : 'text-base-content/72'"
        title="练习时长"
      >
        <Icon icon="solar:clock-circle-linear" class="text-base" />
        <span>{{ elapsedLabel }}</span>
      </div>

      <div class="dropdown dropdown-bottom dropdown-end">
        <button
          type="button"
          tabindex="0"
          class="btn btn-ghost btn-sm h-8 min-h-0 gap-1.5 rounded-md px-2 text-sm font-semibold shadow-none hover:bg-base-200/70"
        >
          <Icon :icon="currentModeItem.icon" class="text-lg" />
          <span class="hidden sm:inline">{{ currentModeItem.label }}</span>
          <Icon icon="solar:alt-arrow-down-linear" class="text-sm text-base-content/55" />
        </button>
        <ul tabindex="0" class="dropdown-content menu z-[120] mt-2 w-48 overflow-hidden rounded-xl border border-base-300 bg-base-100 p-2 shadow-xl">
          <li v-for="item in modeItems" :key="item.key">
            <button
              type="button"
              class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left"
              :class="[
                item.disabled ? 'pointer-events-none opacity-45' : '',
                item.mode === currentMode ? 'bg-primary/12 text-primary' : 'text-base-content hover:bg-base-200/70',
              ]"
              :disabled="item.disabled"
              @click="item.mode && $emit('switch-mode', item.mode)"
            >
              <Icon :icon="item.icon" class="text-lg" />
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-bold">{{ item.label }}</span>
                <span class="block truncate text-xs opacity-65">{{ item.description }}</span>
              </span>
            </button>
          </li>
        </ul>
      </div>

      <div class="tooltip tooltip-bottom" data-tip="练习内容">
        <button type="button" class="btn btn-ghost btn-sm btn-circle shadow-none hover:bg-base-200/70" @click="$emit('open-content')">
          <Icon icon="solar:list-check-linear" class="text-lg" />
        </button>
      </div>

      <div class="practice-settings-anchor">
        <div class="tooltip tooltip-bottom" data-tip="设置">
          <button
            ref="settingsButtonRef"
            type="button"
            data-practice-settings-toggle="true"
            class="btn btn-ghost btn-sm btn-circle shadow-none hover:bg-base-200/70"
            :class="settingsVisible ? 'bg-base-200/80 text-primary' : ''"
            @click="$emit('toggle-settings')"
          >
            <Icon icon="solar:settings-linear" class="text-lg" />
          </button>
        </div>

        <Transition name="practice-settings">
          <section v-if="settingsVisible" ref="settingsMenuRef" class="practice-settings-menu" role="menu" aria-label="练习设置">
            <div class="practice-settings-head">
              <strong>练习设置</strong>
              <span>只影响当前浏览器的练习体验</span>
            </div>

            <div class="practice-settings-tabs" role="tablist" aria-label="练习设置分类">
              <button
                v-for="tab in settingsTabs"
                :key="tab.key"
                type="button"
                class="practice-settings-tab"
                :class="activeSettingsTab === tab.key ? 'is-active' : ''"
                role="tab"
                :aria-selected="activeSettingsTab === tab.key"
                @click="activeSettingsTab = tab.key"
              >
                {{ tab.label }}
              </button>
            </div>

            <div class="practice-settings-grid">
              <div v-if="activeSettingsTab === 'display'" class="practice-settings-block">
                <p class="practice-settings-label">答案显示风格</p>
                <div class="practice-settings-segment">
                  <button
                    v-for="item in answerDisplayStyleOptions"
                    :key="item.value"
                    type="button"
                    :class="['practice-settings-choice', answerDisplayStyle === item.value ? 'is-active' : '']"
                    @click="$emit('set-answer-style', item.value)"
                  >
                    <span>{{ item.label }}</span>
                    <small>{{ item.description }}</small>
                  </button>
                </div>

                <div class="practice-settings-subblock">
                  <p class="practice-settings-label">练习页面主题</p>
                  <div class="practice-settings-theme-grid">
                    <button
                      v-for="item in practiceThemeOptions"
                      :key="item.value"
                      type="button"
                      :class="['practice-settings-choice practice-settings-theme-choice', practiceTheme === item.value ? 'is-active' : '']"
                      @click="$emit('set-theme', item.value)"
                    >
                      <span>{{ item.label }}</span>
                      <small>{{ item.description }}</small>
                    </button>
                  </div>
                </div>
              </div>

              <div v-if="activeSettingsTab === 'voice'" class="practice-settings-block">
                <p class="practice-settings-label">发音偏好</p>
                <p class="practice-settings-static">美式女声 · 美式</p>
                <div class="practice-settings-sliders">
                  <label>
                    <span>语速 {{ ttsRate.toFixed(1) }}x</span>
                    <input type="range" min="0.7" max="1.3" step="0.1" :value="ttsRate" @input="$emit('set-tts-rate', $event)" />
                  </label>
                  <label>
                    <span>音量 {{ ttsVolume }}%</span>
                    <input type="range" min="40" max="100" step="5" :value="ttsVolume" @input="$emit('set-tts-volume', $event)" />
                  </label>
                </div>
                <button type="button" class="practice-settings-ghost-btn" @click="$emit('preview-voice')">
                  <Icon icon="solar:volume-loud-linear" />
                  试听当前句
                </button>
              </div>

              <div v-if="activeSettingsTab === 'practice'" class="practice-settings-block">
                <p class="practice-settings-label">自动播放次数</p>
                <div class="practice-settings-counts">
                  <button
                    v-for="count in playCountOptions"
                    :key="`auto-${count}`"
                    type="button"
                    :class="['practice-settings-count', autoPlayCount === count ? 'is-active' : '']"
                    @click="$emit('set-auto-play-count', count)"
                  >
                    {{ count }}次
                  </button>
                </div>
                <p class="practice-settings-note">每题出现时自动朗读。</p>
              </div>

              <div v-if="activeSettingsTab === 'practice'" class="practice-settings-block">
                <p class="practice-settings-label">答对播放次数</p>
                <div class="practice-settings-counts">
                  <button
                    v-for="count in playCountOptions"
                    :key="`correct-${count}`"
                    type="button"
                    :class="['practice-settings-count', correctReplayCount === count ? 'is-active' : '']"
                    @click="$emit('set-correct-replay-count', count)"
                  >
                    {{ count }}次
                  </button>
                </div>
                <p class="practice-settings-note">答对后再次朗读巩固。</p>
              </div>

              <div v-if="activeSettingsTab === 'practice'" class="practice-settings-block practice-settings-row">
                <div>
                  <p class="practice-settings-label">分段练习</p>
                  <p class="practice-settings-note">
                    {{ canUseSegmentedPractice ? '按练习单元逐步完成。' : '当前章节暂无拆分数据。' }}
                  </p>
                </div>
                <input
                  type="checkbox"
                  class="toggle toggle-primary toggle-sm"
                  :checked="segmentedPracticeEnabled"
                  :disabled="!canUseSegmentedPractice"
                  @change="$emit('change-segmented', $event)"
                />
              </div>

              <div v-if="activeSettingsTab === 'practice'" class="practice-settings-block">
                <p class="practice-settings-label">判题规则</p>
                <div class="practice-settings-rule-list">
                  <label class="practice-settings-rule-item">
                    <span>忽略大小写</span>
                    <input type="checkbox" class="toggle toggle-primary toggle-sm" :checked="ignoreCase" @change="$emit('change-ignore-case', $event)" />
                  </label>
                  <label class="practice-settings-rule-item">
                    <span>忽略人名</span>
                    <input
                      type="checkbox"
                      class="toggle toggle-primary toggle-sm"
                      :checked="ignorePersonNames"
                      @change="$emit('change-ignore-person-names', $event)"
                    />
                  </label>
                </div>
              </div>

              <div v-if="activeSettingsTab === 'display'" class="practice-settings-block">
                <div class="practice-settings-inline-head">
                  <p class="practice-settings-label">字体</p>
                  <div class="practice-settings-counts">
                    <button type="button" :class="['practice-settings-count', fontFamily === 'system' ? 'is-active' : '']" @click="$emit('set-font-family', 'system')">
                      系统
                    </button>
                    <button type="button" :class="['practice-settings-count', fontFamily === 'anonymouspro' ? 'is-active' : '']" @click="$emit('set-font-family', 'anonymouspro')">
                      等宽
                    </button>
                  </div>
                </div>
                <p class="practice-settings-note">预览字体：<span class="practice-settings-font-preview">Hello! Nice to meet you.</span></p>
              </div>

            </div>
          </section>
        </Transition>
      </div>

      <div class="tooltip tooltip-bottom" data-tip="暂停练习">
        <button type="button" class="btn btn-ghost btn-sm btn-circle shadow-none hover:bg-base-200/70" @click="$emit('open-pause')">
          <Icon icon="solar:pause-circle-linear" class="text-lg" />
        </button>
      </div>

      <div class="tooltip tooltip-bottom" data-tip="重置进度">
        <button type="button" class="btn btn-ghost btn-sm btn-circle text-error shadow-none hover:bg-error/10" @click="$emit('open-reset')">
          <Icon icon="solar:restart-linear" class="text-lg" />
        </button>
      </div>
    </div>
  </header>

  <div class="mt-1 px-3 leading-none md:px-5">
    <progress class="progress progress-primary block h-[6px] w-full" :value="progressPercent" max="100"></progress>
  </div>
</template>

<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { ref, type PropType } from 'vue';
import type { PracticeMode } from '../../../api/types';
import type { PracticeAnswerDisplayStyle, PracticePageTheme } from '../../../composables/usePracticeSettings';

type ModeItem = {
  key: string;
  label: string;
  description: string;
  icon: string;
  mode?: PracticeMode;
  disabled?: boolean;
};

defineProps({
  chapterTitle: { type: String, default: '' },
  currentIndex: { type: Number, required: true },
  total: { type: Number, required: true },
  elapsedLabel: { type: String, required: true },
  pageInactivePaused: { type: Boolean, required: true },
  currentMode: { type: String as PropType<PracticeMode>, required: true },
  modeItems: { type: Array as PropType<ReadonlyArray<ModeItem>>, required: true },
  currentModeItem: { type: Object as PropType<ModeItem>, required: true },
  settingsVisible: { type: Boolean, required: true },
  answerDisplayStyleOptions: { type: Array as PropType<ReadonlyArray<{ label: string; value: PracticeAnswerDisplayStyle; description: string }>>, required: true },
  answerDisplayStyle: { type: String as PropType<PracticeAnswerDisplayStyle>, required: true },
  practiceThemeOptions: { type: Array as PropType<ReadonlyArray<{ label: string; value: PracticePageTheme; description: string }>>, required: true },
  practiceTheme: { type: String as PropType<PracticePageTheme>, required: true },
  ttsRate: { type: Number, required: true },
  ttsVolume: { type: Number, required: true },
  playCountOptions: { type: Array as PropType<ReadonlyArray<number>>, required: true },
  autoPlayCount: { type: Number, required: true },
  correctReplayCount: { type: Number, required: true },
  canUseSegmentedPractice: { type: Boolean, required: true },
  segmentedPracticeEnabled: { type: Boolean, required: true },
  ignoreCase: { type: Boolean, required: true },
  ignorePersonNames: { type: Boolean, required: true },
  fontFamily: { type: String as PropType<'system' | 'anonymouspro'>, required: true },
  progressPercent: { type: Number, required: true },
});

defineEmits<{
  (e: 'open-exit'): void;
  (e: 'switch-mode', mode: PracticeMode): void;
  (e: 'open-content'): void;
  (e: 'toggle-settings'): void;
  (e: 'set-answer-style', value: PracticeAnswerDisplayStyle): void;
  (e: 'set-theme', value: PracticePageTheme): void;
  (e: 'set-tts-rate', event: Event): void;
  (e: 'set-tts-volume', event: Event): void;
  (e: 'preview-voice'): void;
  (e: 'set-auto-play-count', count: number): void;
  (e: 'set-correct-replay-count', count: number): void;
  (e: 'change-segmented', event: Event): void;
  (e: 'change-ignore-case', event: Event): void;
  (e: 'change-ignore-person-names', event: Event): void;
  (e: 'set-font-family', value: 'system' | 'anonymouspro'): void;
  (e: 'open-pause'): void;
  (e: 'open-reset'): void;
}>();

const settingsMenuRef = ref<HTMLElement | null>(null);
const settingsButtonRef = ref<HTMLButtonElement | null>(null);
const settingsTabs = [
  { key: 'display', label: '显示' },
  { key: 'practice', label: '练习' },
  { key: 'voice', label: '发音' },
] as const;
const activeSettingsTab = ref<(typeof settingsTabs)[number]['key']>('display');
defineExpose({ settingsMenuRef, settingsButtonRef });
</script>

<style scoped>
.practice-settings-anchor {
  position: relative;
}

.practice-settings-menu {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 130;
  width: min(300px, calc(100vw - 24px));
  border: 1px solid color-mix(in srgb, var(--color-base-content) 10%, transparent);
  border-radius: 18px;
  background: color-mix(in srgb, var(--color-base-100) 96%, transparent);
  box-shadow: 0 22px 52px color-mix(in srgb, #10233f 18%, transparent);
  backdrop-filter: blur(18px);
  overflow: hidden;
}

.practice-settings-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 18px 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.practice-settings-head strong {
  font-size: 16px;
  font-weight: 900;
  color: var(--color-base-content);
}

.practice-settings-head span {
  font-size: 12px;
  font-weight: 700;
  color: color-mix(in srgb, var(--color-base-content) 52%, transparent);
}

.practice-settings-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  padding: 14px;
}

.practice-settings-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 12px 14px 0;
}

.practice-settings-tab {
  border: 0;
  border-radius: 10px;
  background: color-mix(in srgb, var(--color-base-200) 45%, transparent);
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
  font-size: 12px;
  font-weight: 900;
  height: 32px;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease;
}

.practice-settings-tab.is-active {
  background: color-mix(in srgb, var(--color-primary) 12%, var(--color-base-100));
  color: var(--color-primary);
}

.practice-settings-block {
  min-width: 0;
  border-radius: 14px;
  background: color-mix(in srgb, var(--color-base-200) 56%, transparent);
  padding: 12px;
}

.practice-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.practice-settings-rule-list {
  display: grid;
  gap: 8px;
}

.practice-settings-rule-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-radius: 10px;
  padding: 8px 10px;
  background: color-mix(in srgb, var(--color-base-100) 84%, transparent);
  font-size: 12px;
  font-weight: 800;
  color: color-mix(in srgb, var(--color-base-content) 74%, transparent);
}

.practice-settings-label {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 900;
  color: color-mix(in srgb, var(--color-base-content) 82%, transparent);
}

.practice-settings-note {
  margin: 8px 0 0;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.45;
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
}

.practice-settings-inline-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.practice-settings-inline-head .practice-settings-label {
  margin: 0;
}

.practice-settings-inline-head .practice-settings-counts {
  justify-content: flex-end;
}

.practice-settings-font-preview {
  font-size: 12px;
  font-weight: 800;
  color: color-mix(in srgb, var(--color-base-content) 74%, transparent);
}

.practice-settings-subblock {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.practice-settings-segment,
.practice-settings-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.practice-settings-theme-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.practice-settings-theme-choice {
  flex: none;
}

.practice-settings-choice,
.practice-settings-count,
.practice-settings-ghost-btn {
  border: 0;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.practice-settings-choice {
  flex: 1 1 76px;
  border-radius: 12px;
  padding: 9px 10px;
  text-align: left;
  color: color-mix(in srgb, var(--color-base-content) 68%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 82%, transparent);
}

.practice-settings-choice span {
  display: block;
  font-size: 12px;
  font-weight: 900;
}

.practice-settings-choice small {
  display: block;
  margin-top: 3px;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.35;
  opacity: 0.7;
}

.practice-settings-choice.is-active,
.practice-settings-count.is-active {
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 13%, var(--color-base-100));
}

.practice-settings-choice:hover,
.practice-settings-count:hover,
.practice-settings-ghost-btn:hover {
  transform: translateY(-1px);
  background: color-mix(in srgb, var(--color-primary) 9%, var(--color-base-100));
}

.practice-settings-count {
  min-width: 52px;
  border-radius: 999px;
  padding: 7px 10px;
  font-size: 12px;
  font-weight: 900;
  color: color-mix(in srgb, var(--color-base-content) 66%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 82%, transparent);
}

.practice-settings-select {
  width: 100%;
  height: 34px;
  border: 0;
  border-radius: 10px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 800;
  color: var(--color-base-content);
  background: color-mix(in srgb, var(--color-base-100) 88%, transparent);
  outline: none;
}

.practice-settings-select:focus {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 30%, transparent);
}

.practice-settings-static {
  margin: 0;
  display: inline-flex;
  align-items: center;
  width: 100%;
  min-height: 34px;
  border-radius: 10px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 800;
  color: var(--color-base-content);
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100) 90%);
}

.practice-settings-sliders {
  display: grid;
  gap: 8px;
  margin-top: 10px;
}

.practice-settings-sliders label {
  display: grid;
  gap: 5px;
  font-size: 11px;
  font-weight: 800;
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
}

.practice-settings-sliders input {
  width: 100%;
  accent-color: var(--color-primary);
}

.practice-settings-ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  border-radius: 999px;
  padding: 7px 10px;
  font-size: 12px;
  font-weight: 900;
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 9%, transparent);
}

.practice-settings-enter-active,
.practice-settings-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.practice-settings-enter-from,
.practice-settings-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.985);
}

@media (max-width: 768px) {
  .practice-settings-grid {
    grid-template-columns: 1fr;
  }
}
</style>
