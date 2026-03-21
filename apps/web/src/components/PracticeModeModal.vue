<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, ref, watch } from 'vue';
import type { ChapterProgress, PracticeDifficulty, PracticeMode } from '../api/types';
import { useTheme } from '../composables/useTheme';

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
  submit: [payload: { mode: PracticeMode; difficulty: PracticeDifficulty; action: 'resume' | 'restart' | 'reset-restart' }];
}>();

const { resolvedTheme } = useTheme();
const isDarkTheme = computed(() => resolvedTheme.value === 'dark');

const pendingDifficulty = ref<PracticeDifficulty>('advanced');
const pendingPracticeMode = ref<PracticeMode>('translate');

const difficultyOptions: Array<{
  label: string;
  value: PracticeDifficulty;
  caption: string;
  detail: string;
  icon: string;
}> = [
  {
    label: '初级',
    value: 'beginner',
    caption: '句子 + 语块 + 组合语块 + 短语单词',
    detail: '适合刚接触章节内容时逐层拆解练习。',
    icon: 'solar:rocket-2-linear',
  },
  {
    label: '中级',
    value: 'intermediate',
    caption: '句子 + 语块 + 组合语块',
    detail: '保留结构化练习，减少单词级拆分。',
    icon: 'solar:medal-ribbons-star-linear',
  },
  {
    label: '高级',
    value: 'advanced',
    caption: '仅练整句',
    detail: '保持当前完整句子听写体验。',
    icon: 'solar:crown-linear',
  },
];

const practiceModeOptions: Array<{
  label: string;
  value: PracticeMode;
  summary: string;
  icon: string;
}> = [
  {
    label: '中译英模式',
    value: 'translate',
    summary: '根据提示组织英文表达',
    icon: 'solar:chat-round-line-linear',
  },
  {
    label: '听写模式',
    value: 'dictation',
    summary: '隐藏中文提示，边听边写强化句型',
    icon: 'solar:pen-2-linear',
  },
  {
    label: '听力模式',
    value: 'listening',
    summary: '直接显示答案并播放发音',
    icon: 'solar:music-note-4-linear',
  },
];

function difficultyProgressIndex(
  progress: ChapterProgress | null | undefined,
  practiceMode: PracticeMode,
  difficulty: PracticeDifficulty,
) {
  if (!progress) return 0;
  if (practiceMode === 'translate') {
    if (difficulty === 'beginner') return progress.translateBeginnerPracticeItemIndex || 0;
    if (difficulty === 'intermediate') return progress.translateIntermediatePracticeItemIndex || 0;
    return progress.translateAdvancedPracticeItemIndex || 0;
  }
  if (practiceMode === 'dictation') {
    if (difficulty === 'beginner') return progress.dictationBeginnerPracticeItemIndex || 0;
    if (difficulty === 'intermediate') return progress.dictationIntermediatePracticeItemIndex || 0;
    return progress.dictationAdvancedPracticeItemIndex || 0;
  }
  if (difficulty === 'beginner') return progress.listeningBeginnerPracticeItemIndex || 0;
  if (difficulty === 'intermediate') return progress.listeningIntermediatePracticeItemIndex || 0;
  return progress.listeningAdvancedPracticeItemIndex || 0;
}

function defaultDifficultyForMode(progress: ChapterProgress | null | undefined, practiceMode: PracticeMode): PracticeDifficulty {
  const advancedIndex = difficultyProgressIndex(progress, practiceMode, 'advanced');
  if (advancedIndex > 0) return 'advanced';
  const intermediateIndex = difficultyProgressIndex(progress, practiceMode, 'intermediate');
  if (intermediateIndex > 0) return 'intermediate';
  const beginnerIndex = difficultyProgressIndex(progress, practiceMode, 'beginner');
  if (beginnerIndex > 0) return 'beginner';
  return 'advanced';
}

const pendingDifficultyProgressIndex = computed(() =>
  difficultyProgressIndex(props.progress, pendingPracticeMode.value, pendingDifficulty.value),
);
const pendingCanResume = computed(() => pendingDifficultyProgressIndex.value > 0);
const pendingHasAnyProgress = computed(() => {
  if (!props.progress) return false;
  return (
    difficultyProgressIndex(props.progress, pendingPracticeMode.value, 'beginner') > 0 ||
    difficultyProgressIndex(props.progress, pendingPracticeMode.value, 'intermediate') > 0 ||
    difficultyProgressIndex(props.progress, pendingPracticeMode.value, 'advanced') > 0
  );
});
const selectedDifficultyOption = computed(
  () => difficultyOptions.find((item) => item.value === pendingDifficulty.value) || difficultyOptions[2],
);
const selectedPracticeModeOption = computed(
  () => practiceModeOptions.find((item) => item.value === pendingPracticeMode.value) || practiceModeOptions[0],
);

function syncSelection() {
  pendingPracticeMode.value = props.initialMode;
  pendingDifficulty.value = defaultDifficultyForMode(props.progress, props.initialMode);
}

watch(
  () => [props.open, props.initialMode, props.progress] as const,
  ([open]) => {
    if (!open) return;
    syncSelection();
  },
  { immediate: true },
);

watch([pendingPracticeMode, () => props.progress, () => props.open], ([mode, progress, open]) => {
  if (!open) return;
  pendingDifficulty.value = defaultDifficultyForMode(progress, mode);
});

function submit(action: 'resume' | 'restart' | 'reset-restart') {
  emit('submit', {
    mode: pendingPracticeMode.value,
    difficulty: pendingDifficulty.value,
    action,
  });
}
</script>

<template>
  <div v-if="open" class="modal modal-open">
    <div
      class="modal-box w-11/12 max-w-5xl overflow-hidden rounded-[1.8rem] border p-0 shadow-2xl"
      :class="
        isDarkTheme
          ? 'border-white/8 bg-slate-950 text-slate-50'
          : 'border-base-300/70 bg-base-100 text-base-content'
      "
    >
      <div class="relative flex h-[600px] flex-col md:flex-row">
        <button
          type="button"
          class="absolute right-6 top-6 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors"
          :class="
            isDarkTheme
              ? 'text-slate-400 hover:bg-white/6 hover:text-slate-100'
              : 'text-base-content/38 hover:bg-base-200 hover:text-base-content/70'
          "
          @click="emit('close')"
        >
          <Icon icon="mdi:close" class="text-2xl" />
        </button>

        <aside
          class="flex w-full flex-col border-b p-7 md:w-[31%] md:border-b-0 md:border-r"
          :class="
            isDarkTheme
              ? 'border-white/8 bg-[linear-gradient(180deg,rgba(41,55,78,0.98),rgba(27,37,56,0.98))]'
              : 'border-[#ece6dc] bg-[#fdfaf5]'
          "
        >
          <div class="mb-6">
            <h3 class="text-2xl font-black tracking-tight" :class="isDarkTheme ? 'text-slate-50' : 'text-slate-800'">
              选择练习模式
            </h3>
            <p class="mt-1 text-sm font-medium" :class="isDarkTheme ? 'text-slate-300/70' : 'text-slate-400'">
              Select Practice Mode
            </p>
          </div>

          <nav class="flex-grow space-y-4">
            <button
              v-for="mode in practiceModeOptions"
              :key="mode.value"
              type="button"
              class="w-full rounded-[1.4rem] border p-3.5 text-left transition-all duration-200"
              :class="
                pendingPracticeMode === mode.value
                  ? isDarkTheme
                    ? 'border-primary/65 bg-white/10 shadow-[0_14px_28px_rgba(0,0,0,0.2)]'
                    : 'border-primary/80 bg-white shadow-[0_12px_24px_rgba(247,134,49,0.12)]'
                  : isDarkTheme
                    ? 'border-white/8 bg-white/5 hover:border-primary/35 hover:bg-white/8 hover:shadow-[0_12px_24px_rgba(0,0,0,0.16)]'
                    : 'border-gray-100 bg-white hover:border-primary/30 hover:shadow-[0_12px_22px_rgba(15,23,42,0.08)]'
              "
              @click="pendingPracticeMode = mode.value"
            >
              <div class="flex items-center gap-3.5">
                <div
                  class="flex h-12 w-12 shrink-0 items-center justify-center rounded-[1rem] border transition-all"
                  :class="
                    pendingPracticeMode === mode.value
                      ? isDarkTheme
                        ? 'border-primary/18 bg-[linear-gradient(180deg,rgba(247,134,49,0.2),rgba(247,134,49,0.08))] text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
                        : 'border-primary/10 bg-[linear-gradient(180deg,rgba(247,134,49,0.16),rgba(247,134,49,0.06))] text-primary shadow-[0_10px_18px_rgba(247,134,49,0.12)]'
                      : isDarkTheme
                        ? 'border-white/6 bg-[linear-gradient(180deg,rgba(23,39,66,0.96),rgba(18,31,52,0.92))] text-slate-300/75'
                        : 'border-gray-100 bg-[linear-gradient(180deg,#f8fafc,#f1f5f9)] text-gray-400'
                  "
                >
                  <Icon :icon="mode.icon" class="text-[1.6rem]" />
                </div>

                <div class="min-w-0 flex-1">
                  <h4 class="truncate text-[1.1rem] font-black tracking-tight" :class="isDarkTheme ? 'text-slate-50' : 'text-gray-800'">
                    {{ mode.label }}
                  </h4>
                </div>

                <Icon
                  icon="solar:alt-arrow-right-linear"
                  class="text-xl"
                  :class="
                    pendingPracticeMode === mode.value
                      ? 'text-primary'
                      : isDarkTheme
                        ? 'text-slate-400/70'
                        : 'text-gray-300'
                  "
                />
              </div>
            </button>
          </nav>

          <div
            class="mt-6 rounded-[1.1rem] p-3.5 text-xs leading-6"
            :class="
              isDarkTheme
                ? 'bg-white/8 text-primary'
                : 'bg-[#fff1ee] text-primary'
            "
          >
            {{
              pendingCanResume
                ? `当前难度有进度，你上次练到了第 ${pendingDifficultyProgressIndex + 1} 题，可以继续练习或重新开始。`
                : pendingHasAnyProgress
                  ? '其他难度存在续练进度。若切换当前难度开始练习，将清空该模式下所有难度的续练断点。'
                  : '当前章节还没有续练进度，确认难度后即可开始练习。'
            }}
          </div>
        </aside>

        <main
          class="flex flex-1 flex-col overflow-y-auto px-7 py-7 md:px-8 md:py-7"
          :class="
            isDarkTheme
              ? 'bg-[linear-gradient(180deg,rgba(15,23,42,0.98),rgba(15,23,42,0.94))]'
              : 'bg-white'
          "
        >
          <section>
            <div class="mb-5 flex flex-wrap items-center gap-3">
              <span class="badge badge-primary rounded-full border-0 px-3 py-3 text-xs font-semibold shadow-sm">
                {{ selectedPracticeModeOption.label }}
              </span>
              <span
                class="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
                :class="
                  isDarkTheme
                    ? 'bg-emerald-400/16 text-emerald-300'
                    : 'bg-[#eff6f3] text-[#3eb086]'
                "
              >
                {{ chapterTitle }}
              </span>
            </div>

            <h2 class="text-[2.7rem] font-black tracking-[-0.06em] md:text-[3rem]" :class="isDarkTheme ? 'text-slate-50' : 'text-gray-800'">
              {{ selectedPracticeModeOption.label }}
            </h2>
            <p class="mt-3 text-base font-medium leading-7 md:text-[1.05rem]" :class="isDarkTheme ? 'text-slate-300/76' : 'text-gray-500'">
              {{ selectedPracticeModeOption.summary }}。{{ selectedDifficultyOption.detail }}
            </p>
          </section>

          <section class="mt-7">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div class="inline-flex items-center gap-2" :class="isDarkTheme ? 'text-slate-300/80' : 'text-gray-600'">
                <Icon icon="solar:graph-up-linear" class="text-lg" />
                <span class="font-bold">选择难度</span>
              </div>
              <div class="text-sm font-medium">
                <span class="font-bold text-primary">{{ selectedDifficultyOption.label }}</span>
                <span class="mx-2" :class="isDarkTheme ? 'text-slate-500' : 'text-gray-300'">·</span>
                <span :class="isDarkTheme ? 'text-slate-300/70' : 'text-gray-400'">
                  {{ selectedDifficultyOption.caption }}
                </span>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
              <button
                v-for="item in difficultyOptions"
                :key="item.value"
                type="button"
                class="relative overflow-hidden rounded-[1.3rem] border p-4 text-left transition-all duration-200"
                :class="
                  pendingDifficulty === item.value
                    ? isDarkTheme
                      ? 'border-primary/70 bg-[linear-gradient(180deg,rgba(247,134,49,0.12),rgba(255,255,255,0.03))] shadow-[0_18px_32px_rgba(0,0,0,0.22)]'
                      : 'border-primary bg-white shadow-lg shadow-primary/8'
                    : isDarkTheme
                      ? 'border-white/8 bg-white/5 hover:-translate-y-0.5 hover:border-primary/28 hover:bg-white/7 hover:shadow-[0_14px_26px_rgba(0,0,0,0.16)]'
                      : 'border-gray-200 bg-white hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_16px_28px_rgba(15,23,42,0.08)]'
                "
                @click="pendingDifficulty = item.value"
              >
                <div
                  class="pointer-events-none absolute inset-x-0 top-0 h-14 opacity-0 transition-opacity"
                  :class="
                    pendingDifficulty === item.value
                      ? isDarkTheme
                        ? 'opacity-100 bg-[radial-gradient(circle_at_top,rgba(247,134,49,0.24),transparent_70%)]'
                        : 'opacity-100 bg-[radial-gradient(circle_at_top,rgba(247,134,49,0.18),transparent_72%)]'
                      : ''
                  "
                ></div>
                <span
                  v-if="difficultyProgressIndex(progress, pendingPracticeMode, item.value) > 0"
                  class="absolute right-4 top-4 inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none"
                  :class="
                    isDarkTheme
                      ? 'bg-primary/16 text-primary'
                      : 'bg-primary/10 text-primary'
                  "
                >
                  有进度
                </span>

                <div class="relative flex h-full flex-col">
                  <div class="flex items-center gap-2.5">
                    <div
                      class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.9rem] border"
                      :class="
                        pendingDifficulty === item.value
                          ? isDarkTheme
                            ? 'border-primary/16 bg-primary/10 text-primary'
                            : 'border-primary/10 bg-primary/5 text-primary'
                          : isDarkTheme
                            ? 'border-white/6 bg-white/5 text-slate-300/75'
                            : 'border-gray-100 bg-gray-50 text-gray-400'
                      "
                    >
                      <Icon :icon="item.icon" class="text-[1.2rem]" />
                    </div>

                    <h4 class="text-[1.45rem] font-black tracking-tight" :class="isDarkTheme ? 'text-slate-50' : 'text-gray-800'">
                      {{ item.label }}
                    </h4>
                  </div>
                  <p class="mb-0 mt-3 min-h-[38px] text-xs leading-relaxed" :class="isDarkTheme ? 'text-slate-300/58' : 'text-gray-400'">
                    {{ item.detail }}
                  </p>
                </div>
              </button>
            </div>
          </section>

          <footer class="mt-auto flex items-center justify-end gap-4 pt-5">
            <button
              type="button"
              class="px-6 py-3 text-base font-bold transition-colors"
              :class="
                isDarkTheme
                  ? 'text-slate-300/72 hover:text-slate-100'
                  : 'text-gray-500 hover:text-gray-800'
              "
              @click="emit('close')"
            >
              取消
            </button>

            <button
              v-if="pendingCanResume"
              type="button"
              class="rounded-[1.2rem] border px-8 py-4 text-base font-bold transition-all"
              :class="
                isDarkTheme
                  ? 'border-primary/38 bg-transparent text-primary hover:bg-primary/10'
                  : 'border-primary/30 bg-white text-primary hover:bg-primary/5'
              "
              @click="submit('restart')"
            >
              重新开始
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-3 rounded-[1.2rem] px-10 py-4 text-base font-black text-white shadow-lg transition-all active:scale-[0.98]"
              :class="isDarkTheme ? 'bg-primary shadow-primary/25 hover:bg-primary/90' : 'bg-primary shadow-primary/30 hover:bg-primary/90'"
              @click="submit(pendingCanResume ? 'resume' : pendingHasAnyProgress ? 'reset-restart' : 'restart')"
            >
              <span>{{ pendingCanResume ? '继续练习' : pendingHasAnyProgress ? '重置并重新开始' : '开始练习' }}</span>
              <span class="inline-flex rounded-full bg-white/20 p-1.5">
                <Icon icon="solar:play-bold" class="text-lg" />
              </span>
            </button>
          </footer>
        </main>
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
