<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, ref, watch } from 'vue';
import type { ChapterProgress, PracticeMode } from '../../../api/types';
import { useTheme } from '../../../composables/useTheme';

const props = withDefaults(
  defineProps<{
    open: boolean;
    chapterTitle: string;
    progress: ChapterProgress | null;
    initialMode?: PracticeMode;
  }>(),
  {
    initialMode: 'translate',
  },
);

const emit = defineEmits<{
  close: [];
  submit: [payload: { mode: PracticeMode; action: 'resume' | 'restart' }];
}>();

const { resolvedTheme } = useTheme();
const isDarkTheme = computed(() => resolvedTheme.value === 'dark');
const pendingPracticeMode = ref<PracticeMode>('translate');

const practiceModeOptions: Array<{
  label: string;
  value: PracticeMode;
  summary: string;
  detail: string;
  icon: string;
  accentClass: string;
  softClass: string;
}> = [
  {
    label: '中译英模式',
    value: 'translate',
    summary: '根据中文提示主动组织整句英文。',
    detail: '适合训练表达、句型输出和完整造句能力。',
    icon: 'solar:chat-round-line-linear',
    accentClass: 'text-primary',
    softClass: 'bg-primary/10',
  },
  {
    label: '听写模式',
    value: 'dictation',
    summary: '边听边写，强化句型和拼写。',
    detail: '适合已经比较熟悉句意后继续巩固语音与拼写。',
    icon: 'solar:pen-2-linear',
    accentClass: 'text-[#2a9d99]',
    softClass: 'bg-[#edf9f8]',
  },
  {
    label: '听力模式',
    value: 'listening',
    summary: '先建立整句声音印象和节奏感。',
    detail: '更适合预热、感知和整句理解。',
    icon: 'solar:music-note-4-linear',
    accentClass: 'text-[#2a9d99]',
    softClass: 'bg-[#ebfbf8]',
  },
  {
    label: '拼图模式',
    value: 'puzzle',
    summary: '点击词块拼出完整句子。',
    detail: '适合通过重组词序强化语块记忆和句子结构。',
    icon: 'solar:puzzle-linear',
    accentClass: 'text-[#6b5cff]',
    softClass: 'bg-[#f1efff]',
  },
];

function modeProgressIndex(progress: ChapterProgress | null | undefined, practiceMode: PracticeMode) {
  if (!progress) return 0;
  if (practiceMode === 'translate') return progress.translatePracticeItemIndex || 0;
  if (practiceMode === 'dictation') return progress.dictationPracticeItemIndex || 0;
  if (practiceMode === 'puzzle') return progress.puzzlePracticeItemIndex || 0;
  return progress.listeningPracticeItemIndex || 0;
}

function defaultMode(progress: ChapterProgress | null | undefined, initialMode: PracticeMode): PracticeMode {
  if (modeProgressIndex(progress, initialMode) > 0) return initialMode;
  if (modeProgressIndex(progress, 'translate') > 0) return 'translate';
  if (modeProgressIndex(progress, 'dictation') > 0) return 'dictation';
  if (modeProgressIndex(progress, 'listening') > 0) return 'listening';
  if (modeProgressIndex(progress, 'puzzle') > 0) return 'puzzle';
  return initialMode;
}

const pendingModeProgressIndex = computed(() => modeProgressIndex(props.progress, pendingPracticeMode.value));
const pendingCanResume = computed(() => pendingModeProgressIndex.value > 0);
const pendingHasAnyProgress = computed(() => {
  if (!props.progress) return false;
  return (
    modeProgressIndex(props.progress, 'translate') > 0 ||
    modeProgressIndex(props.progress, 'dictation') > 0 ||
    modeProgressIndex(props.progress, 'listening') > 0 ||
    modeProgressIndex(props.progress, 'puzzle') > 0
  );
});
const selectedPracticeModeOption = computed(
  () => practiceModeOptions.find((item) => item.value === pendingPracticeMode.value) || practiceModeOptions[0],
);

const selectedModeDescription = computed(() => {
  if (pendingCanResume.value) {
    return `当前模式已保存续练进度，上次停在第 ${pendingModeProgressIndex.value + 1} 题，可以直接继续。`;
  }
  if (pendingHasAnyProgress.value) {
    return '这个章节在其他练习模式下已经开始过了，当前模式会从第一题重新进入。';
  }
  return '这次会从头开始进入本章练习，建议选择最符合你当前状态的练习方式。';
});

watch(
  () => [props.open, props.initialMode, props.progress] as const,
  ([open]) => {
    if (!open) return;
    pendingPracticeMode.value = defaultMode(props.progress, props.initialMode);
  },
  { immediate: true },
);

function submit(action: 'resume' | 'restart') {
  emit('submit', {
    mode: pendingPracticeMode.value,
    action,
  });
}
</script>

<template>
  <div v-if="open" class="modal modal-open">
    <div
      class="modal-box w-11/12 max-w-[880px] overflow-hidden rounded-[24px] border p-0 shadow-[rgba(0,0,0,0.04)_0px_4px_18px,rgba(0,0,0,0.027)_0px_2.025px_7.84688px,rgba(0,0,0,0.02)_0px_0.8px_2.925px,rgba(0,0,0,0.01)_0px_0.175px_1.04062px]"
      :class="isDarkTheme ? 'border-base-300 bg-base-100 text-base-content' : 'border-base-300 bg-base-100 text-base-content'"
    >
      <div class="relative">
        <button
          type="button"
          class="absolute right-5 top-5 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors"
          :class="isDarkTheme ? 'text-slate-400 hover:bg-white/8 hover:text-slate-100' : 'text-base-content/38 hover:bg-base-200 hover:text-base-content/70'"
          @click="emit('close')"
        >
          <Icon icon="mdi:close" class="text-2xl" />
        </button>

        <section
          class="border-b px-6 pb-6 pt-6 md:px-8 md:pb-7 md:pt-8"
          :class="isDarkTheme ? 'border-base-300 bg-[radial-gradient(circle_at_top_left,rgba(0,117,222,0.2),transparent_30%),linear-gradient(180deg,rgba(17,24,39,0.98),rgba(16,24,38,0.96))]' : 'border-base-300 bg-[radial-gradient(circle_at_top_left,rgba(0,117,222,0.12),transparent_28%),linear-gradient(180deg,#ffffff,#f6f5f4)]'"
        >
          <div class="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div class="max-w-[520px]">
              <p class="text-[11px] font-semibold uppercase tracking-[0.3em]" :class="isDarkTheme ? 'text-slate-300/55' : 'text-[#a39e98]'">
                Chapter Launch
              </p>
              <h2 class="mt-3 text-[2rem] font-black tracking-[-0.05em] md:text-[2.4rem]">
                {{ chapterTitle }}
              </h2>
              <p class="mt-3 text-sm leading-7 md:text-[15px]" :class="isDarkTheme ? 'text-slate-300/75' : 'text-[#615d59]'">
                选择一种更适合你当前状态的进入方式，然后直接开始这一章的练习。
              </p>
            </div>

            <div
              class="flex min-w-[220px] flex-col gap-3 rounded-[22px] border p-4"
              :class="isDarkTheme ? 'border-white/10 bg-white/[0.04]' : 'border-white/70 bg-white/70 shadow-[0_16px_30px_rgba(0,117,222,0.08)]'"
            >
              <div class="flex items-center justify-between gap-3">
                <span class="text-xs font-semibold uppercase tracking-[0.22em]" :class="isDarkTheme ? 'text-slate-300/50' : 'text-[#a39e98]'">当前选择</span>
                <span
                  class="inline-flex rounded-full px-3 py-1 text-xs font-semibold"
                  :class="isDarkTheme ? 'bg-primary/16 text-primary' : 'bg-primary/10 text-primary'"
                >
                  {{ selectedPracticeModeOption.label }}
                </span>
              </div>
              <p class="text-sm leading-6" :class="isDarkTheme ? 'text-slate-300/70' : 'text-[#615d59]'">
                {{ selectedModeDescription }}
              </p>
            </div>
          </div>
        </section>

        <section class="px-6 py-6 md:px-8 md:py-7">
          <div class="grid gap-4 md:grid-cols-3">
            <button
              v-for="mode in practiceModeOptions"
              :key="mode.value"
              type="button"
              class="group relative flex h-full flex-col rounded-[24px] border p-4 text-left transition-all duration-200"
              :class="
                pendingPracticeMode === mode.value
                  ? isDarkTheme
                    ? 'border-white/15 bg-white/[0.08] shadow-[0_18px_35px_rgba(0,0,0,0.22)]'
                    : 'border-[#d8d5d2] bg-white shadow-[0_18px_40px_rgba(35,49,43,0.08)]'
                  : isDarkTheme
                    ? 'border-white/8 bg-white/[0.03] hover:border-white/14 hover:bg-white/[0.06]'
                    : 'border-[#d8d5d2] bg-[#f6f5f4] hover:border-[#d8d5d2] hover:bg-white'
              "
              @click="pendingPracticeMode = mode.value"
            >
              <div class="flex items-start justify-between gap-3">
                <div
                  class="inline-flex h-12 w-12 items-center justify-center rounded-[16px]"
                  :class="isDarkTheme ? 'bg-white/8 text-white' : [mode.softClass, mode.accentClass]"
                >
                  <Icon :icon="mode.icon" class="text-[1.45rem]" />
                </div>
                <span
                  v-if="modeProgressIndex(progress, mode.value) > 0"
                  class="inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none"
                  :class="isDarkTheme ? 'bg-primary/16 text-primary' : 'bg-primary/10 text-primary'"
                >
                  有进度
                </span>
              </div>

              <div class="mt-4 flex-1">
                <h3 class="text-[1.02rem] font-black tracking-tight" :class="isDarkTheme ? 'text-slate-50' : 'text-[#000000f2]'">
                  {{ mode.label }}
                </h3>
                <p class="mt-2 text-sm leading-6" :class="isDarkTheme ? 'text-slate-300/72' : 'text-[#615d59]'">
                  {{ mode.summary }}
                </p>
                <p class="mt-3 text-xs leading-6" :class="isDarkTheme ? 'text-slate-300/52' : 'text-[#a39e98]'">
                  {{ mode.detail }}
                </p>
              </div>

              <div class="mt-5 flex items-center justify-between">
                <span class="text-[11px] font-semibold uppercase tracking-[0.22em]" :class="isDarkTheme ? 'text-slate-300/40' : 'text-[#a39e98]'">
                  {{ pendingPracticeMode === mode.value ? '已选中' : '点击切换' }}
                </span>
                <span
                  class="inline-flex h-9 w-9 items-center justify-center rounded-full border transition-transform duration-200 group-hover:translate-x-0.5"
                  :class="
                    pendingPracticeMode === mode.value
                      ? isDarkTheme
                        ? 'border-white/14 bg-primary text-white'
                        : 'border-primary/15 bg-primary text-white'
                      : isDarkTheme
                        ? 'border-white/10 text-slate-300/60'
                        : 'border-[#d8d5d2] text-[#a39e98]'
                  "
                >
                  <Icon icon="solar:arrow-right-linear" class="text-lg" />
                </span>
              </div>
            </button>
          </div>
        </section>

        <footer
          class="flex flex-col gap-4 border-t px-6 py-5 md:flex-row md:items-center md:justify-between md:px-8"
          :class="isDarkTheme ? 'border-white/10 bg-white/[0.025]' : 'border-[#d8d5d2] bg-[#f6f5f4]'"
        >
          <p class="text-sm leading-6" :class="isDarkTheme ? 'text-slate-300/65' : 'text-[#615d59]'">
            {{ pendingCanResume ? '你可以继续上次的练习，也可以从头重新开始。' : '当前模式还没有历史进度，会从第一题开始。' }}
          </p>

          <div class="flex items-center justify-end gap-3">
            <button
              type="button"
              class="rounded-full px-4 py-2.5 text-sm font-semibold transition-colors"
              :class="isDarkTheme ? 'text-slate-300/72 hover:bg-white/6 hover:text-slate-100' : 'text-[#615d59] hover:bg-white hover:text-[#000000f2]'"
              @click="emit('close')"
            >
              取消
            </button>

            <button
              v-if="pendingCanResume"
              type="button"
              class="rounded-full border px-5 py-2.5 text-sm font-semibold transition-all"
              :class="isDarkTheme ? 'border-white/12 bg-transparent text-slate-100 hover:bg-white/6' : 'border-[#d8d5d2] bg-white text-[#000000f2] hover:border-[#d8d5d2]'"
              @click="submit('restart')"
            >
              重新开始
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-2.5 rounded-full px-5 py-2.5 text-sm font-black text-white shadow-lg shadow-primary/20 transition-all active:scale-[0.98]"
              :class="isDarkTheme ? 'bg-primary hover:bg-primary/90' : 'bg-primary hover:bg-primary/90'"
              @click="submit(pendingCanResume ? 'resume' : 'restart')"
            >
              <span>{{ pendingCanResume ? '继续练习' : '开始练习' }}</span>
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/18">
                <Icon icon="solar:play-bold" class="text-base" />
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop">
      <button type="button" @click="emit('close')">关闭</button>
    </form>
  </div>
</template>

<style scoped>
.modal :is(button, .btn, .modal-backdrop button) {
  cursor: pointer;
}
</style>
