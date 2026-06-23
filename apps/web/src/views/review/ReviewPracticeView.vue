<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useAuth } from '../../composables/useAuth';
import { useFontPreference } from '../../composables/useFontPreference';
import { usePracticeAudio } from '../../composables/usePracticeAudio';
import {
  usePracticeSettings,
  type PracticeAnswerDisplayStyle,
  type PracticePageTheme,
} from '../../composables/usePracticeSettings';
import { usePracticeThemeScope } from '../../composables/usePracticeThemeScope';
import { usePronunciationPreference } from '../../composables/usePronunciationPreference';
import { useReviewPracticeSession } from '../../composables/useReviewPracticeSession';
import { getTencentTtsVoices, type TencentTtsVoiceOption } from '../../composables/useTtsCache';
import { showPracticeQuotaBlockModal } from '../../lib/practiceQuotaBlockModal';
import PracticeTopBar from '../practice/components/PracticeTopBar.vue';
import PracticeWorkspace from '../practice/components/PracticeWorkspace.vue';
import '../practice/components/practice-screen.css';

const router = useRouter();
const { currentUser, saveProfile } = useAuth();
const { fontFamily, setFontFamily } = useFontPreference();
const { practiceSettings, setPracticeSettings } = usePracticeSettings();
const { pronunciation, setPronunciationPreference } = usePronunciationPreference();
const audioUnlocked = shallowRef(false);
const manualReplayCount = shallowRef(0);
const settingsVisible = shallowRef(false);
const exitPromptVisible = shallowRef(false);
const answerPreviewVisible = shallowRef(false);
const ttsVoiceOptions = ref<TencentTtsVoiceOption[]>([{ value: '501008', label: '美式男声' }]);

const ignoreCase = computed(() => currentUser.value?.settings?.practice?.ignoreCase ?? true);
const autoShowAnswerAfter = computed(() => currentUser.value?.settings?.practice?.autoShowAnswerAfter ?? 3);
const answerDisplayStyle = computed(() => practiceSettings.value.answerDisplayStyle);
const practicePageTheme = computed(() => practiceSettings.value.theme);
const autoPlayCount = computed(() => practiceSettings.value.autoPlayCount);
const correctReplayCount = computed(() => practiceSettings.value.correctReplayCount);
const { practiceThemeClass, captureSnapshot, applyScopedRootTheme, restoreRootTheme } =
  usePracticeThemeScope(practicePageTheme);

const session = useReviewPracticeSession({
  ignoreCase: () => ignoreCase.value,
  autoShowAnswerAfter: () => autoShowAnswerAfter.value,
});
const quotaBlocked = computed(() => /练习时长上限|今日已用尽|开通VIP/.test(session.errorMessage.value));
const currentAnswerText = computed(() => session.answerText.value);
const ttsPlaybackOptions = computed(() => ({
  voice: pronunciation.value.ttsVoice,
  rate: pronunciation.value.ttsRate,
  volume: pronunciation.value.ttsVolume,
}));

const answerDisplayStyleOptions: Array<{ label: string; value: PracticeAnswerDisplayStyle; description: string }> = [
  { label: '精简', value: 'compact', description: '只看英文和中文' },
  { label: '标准', value: 'standard', description: '显示音标和词性' },
  { label: '详细', value: 'detailed', description: '显示逐词和语法' },
];
const practiceThemeOptions: Array<{ label: string; value: PracticePageTheme; description: string }> = [
  { label: '亮色模式', value: 'light', description: '清爽明亮' },
  { label: '暗黑模式', value: 'dark', description: '夜间专注' },
  { label: '亮色护眼', value: 'lightEyeCare', description: '柔和暖底' },
  { label: '暗黑护眼', value: 'darkEyeCare', description: '低亮暖暗' },
];
const playCountOptions = [0, 1, 2, 3];
const thresholdOptions: Array<{ label: string; value: number | null }> = [
  { label: '不自动', value: null },
  { label: '1次', value: 1 },
  { label: '2次', value: 2 },
  { label: '3次', value: 3 },
  { label: '4次', value: 4 },
  { label: '5次', value: 5 },
];
const dictationModeItem = {
  key: 'dictation',
  label: '听写',
  description: '根据发音输入英文',
  icon: 'solar:headphones-round-sound-linear',
  mode: 'dictation' as const,
};

const progressPercent = computed(() => {
  const total = session.questions.value.length;
  if (!total) return session.completed.value ? 100 : 0;
  return Math.round(((session.currentIndex.value + Number(session.questionSubmitted.value)) / total) * 100);
});
const answerItems = computed(() =>
  session.currentWords.value.map((token) => {
    const match = token.match(/[.,!?;:]+$/);
    return {
      word: token.replace(/[.,!?;:]+$/g, ''),
      punctuation: match?.[0] || '',
      phonetic: '',
      pos: '',
      meaning: '',
      underlineColor: 'var(--color-primary)',
    };
  }),
);
const phoneticMode = computed<'us' | 'uk'>(() => 'us');
const feedbackText = computed(() => session.feedbackMessage.value || (quotaBlocked.value ? session.errorMessage.value : ''));

const {
  setupEffectAudio,
  playSentence,
  replaySentence,
  playKeyTapFx,
  playSuccessFx,
  playErrorFx,
  playFinishFx,
  destroyAudio,
} = usePracticeAudio({
  audioUnlocked,
  currentAnswerText,
  ttsPlaybackOptions,
  manualReplayCount,
});

watch(
  () => session.currentQuestion.value?.key,
  async (key) => {
    answerPreviewVisible.value = false;
    if (key && session.started.value) {
      await playSentence({ count: autoPlayCount.value });
    }
  },
);

watch(practicePageTheme, () => applyScopedRootTheme());

watch(
  () => session.errorMessage.value,
  (message) => {
    if (/练习时长上限|今日已用尽|开通VIP/.test(message)) {
      showPracticeQuotaBlockModal(message);
    }
  },
);

async function persistSettings(overrides: { ignoreCase?: boolean; autoShowAnswerAfter?: number | null } = {}) {
  if (!currentUser.value) return;
  try {
    await saveProfile({
      settings: {
        appearance: { fontFamily: fontFamily.value },
        pronunciation: {
          ttsVoice: pronunciation.value.ttsVoice,
          ttsRate: pronunciation.value.ttsRate,
          ttsVolume: pronunciation.value.ttsVolume,
        },
        practice: {
          ...practiceSettings.value,
          ignoreCase: overrides.ignoreCase ?? ignoreCase.value,
          autoShowAnswerAfter: overrides.autoShowAnswerAfter ?? autoShowAnswerAfter.value,
        },
      },
    });
  } catch {
    // Local settings remain usable when profile persistence is temporarily unavailable.
  }
}

function setAnswerStyle(value: PracticeAnswerDisplayStyle) {
  setPracticeSettings({ answerDisplayStyle: value });
  void persistSettings();
}

function setTheme(value: PracticePageTheme) {
  setPracticeSettings({ theme: value });
  void persistSettings();
}

function setVoice(event: Event) {
  setPronunciationPreference({ ttsVoice: String((event.target as HTMLSelectElement).value) });
  void persistSettings();
}

function setRate(event: Event) {
  setPronunciationPreference({ ttsRate: Number((event.target as HTMLInputElement).value) });
  void persistSettings();
}

function setVolume(event: Event) {
  setPronunciationPreference({ ttsVolume: Number((event.target as HTMLInputElement).value) });
  void persistSettings();
}

function cycleCount(key: 'autoPlayCount' | 'correctReplayCount') {
  const current = practiceSettings.value[key];
  const index = playCountOptions.indexOf(current);
  setPracticeSettings({ [key]: playCountOptions[(index + 1) % playCountOptions.length] });
  void persistSettings();
}

function toggleIgnoreCase() {
  const next = !ignoreCase.value;
  void persistSettings({ ignoreCase: next });
}

function cycleAutoShowAnswer() {
  const values = thresholdOptions.map((item) => item.value);
  const index = values.indexOf(autoShowAnswerAfter.value);
  void persistSettings({ autoShowAnswerAfter: values[(index + 1) % values.length] });
}

async function startReview() {
  audioUnlocked.value = true;
  session.start();
  await playSentence({ count: autoPlayCount.value });
}

async function submitAnswer() {
  if (session.questionSubmitted.value) {
    await nextQuestion();
    return;
  }
  const wasCorrect = await session.submitAttempt();
  if (wasCorrect) {
    playSuccessFx();
    await playSentence({ count: correctReplayCount.value });
  } else {
    playErrorFx();
  }
}

async function nextQuestion() {
  const wasLast = session.currentIndex.value >= session.questions.value.length - 1;
  await session.nextQuestion();
  if (wasLast) playFinishFx();
}

function handleInputWord(index: number) {
  playKeyTapFx();
  session.onInputWord(index);
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    settingsVisible.value ||
    exitPromptVisible.value ||
    session.loading.value ||
    session.empty.value ||
    session.completed.value
  ) {
    return;
  }

  if (session.questionSubmitted.value && event.key === 'Enter') {
    event.preventDefault();
    void nextQuestion();
  }
}

function toggleAnswer() {
  answerPreviewVisible.value = !answerPreviewVisible.value;
}

function goBack() {
  void session.syncTime();
  void router.push({ name: 'review-book' });
}

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

onMounted(() => {
  captureSnapshot();
  applyScopedRootTheme();
  setupEffectAudio();
  window.addEventListener('keydown', onGlobalKeydown);
  void getTencentTtsVoices().then((voices) => {
    if (voices.length) ttsVoiceOptions.value = voices;
  }).catch(() => undefined);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown);
  destroyAudio();
  restoreRootTheme();
});
</script>

<template>
  <main class="practice-screen" :class="practiceThemeClass">
    <PracticeTopBar
      chapter-title="智能复习"
      :current-index="session.questions.value.length ? session.currentIndex.value : -1"
      :total="session.questions.value.length"
      :elapsed-label="formatTime(session.totalPracticeSeconds.value)"
      :page-inactive-paused="false"
      current-mode="dictation"
      :mode-items="[dictationModeItem]"
      :current-mode-item="dictationModeItem"
      :settings-visible="settingsVisible"
      :answer-display-style-options="answerDisplayStyleOptions"
      :answer-display-style="answerDisplayStyle"
      :practice-theme-options="practiceThemeOptions"
      :practice-theme="practicePageTheme"
      :tts-voice="pronunciation.ttsVoice"
      :tts-voice-options="ttsVoiceOptions"
      :tts-rate="pronunciation.ttsRate"
      :tts-volume="pronunciation.ttsVolume"
      :play-count-options="playCountOptions"
      :auto-play-count="autoPlayCount"
      :correct-replay-count="correctReplayCount"
      :can-use-segmented-practice="false"
      :segmented-practice-enabled="false"
      :ignore-case="ignoreCase"
      :ignore-person-names="false"
      :auto-show-answer-after="autoShowAnswerAfter"
      :auto-add-review-after="null"
      :threshold-options="thresholdOptions"
      :font-family="fontFamily"
      :progress-percent="progressPercent"
      :show-mode-selector="false"
      :show-content-button="false"
      :show-segmented-setting="false"
      :show-person-name-setting="false"
      :show-auto-add-review-setting="false"
      :show-reset-action="false"
      @open-exit="exitPromptVisible = true"
      @toggle-settings="settingsVisible = !settingsVisible"
      @set-answer-style="setAnswerStyle"
      @set-theme="setTheme"
      @set-tts-voice="setVoice"
      @set-tts-rate="setRate"
      @set-tts-volume="setVolume"
      @preview-voice="replaySentence"
      @cycle-auto-play-count="cycleCount('autoPlayCount')"
      @cycle-correct-replay-count="cycleCount('correctReplayCount')"
      @toggle-ignore-case="toggleIgnoreCase"
      @cycle-auto-show-answer-after="cycleAutoShowAnswer"
      @set-font-family="setFontFamily"
      @open-pause="exitPromptVisible = true"
    />

    <section v-if="session.loading.value" class="practice-stage justify-center">
      <span class="loading loading-spinner loading-lg text-primary"></span>
      <p class="mt-4 text-base-content/60">正在整理今日复习内容...</p>
    </section>

    <section v-else-if="session.errorMessage.value && !session.currentQuestion.value" class="practice-stage justify-center">
      <Icon icon="solar:danger-triangle-bold-duotone" class="text-5xl text-error" />
      <p class="mt-4 text-base-content/70">{{ session.errorMessage.value }}</p>
      <button type="button" class="btn btn-primary mt-4 rounded-lg" @click="session.load">重新加载</button>
    </section>

    <section v-else-if="session.empty.value" class="practice-stage justify-center px-5 text-center">
      <Icon icon="solar:check-circle-bold-duotone" class="text-6xl text-success" />
      <h2 class="mt-4 text-2xl font-black">今日没有待复习任务</h2>
      <p class="mt-2 max-w-lg text-sm leading-7 text-base-content/60">
        今天计划中的内容已经完成，新的复习任务会根据艾宾浩斯记忆间隔自动出现。
      </p>
      <button type="button" class="btn btn-primary mt-5 rounded-lg px-6" @click="goBack">返回复习本</button>
    </section>

    <PracticeWorkspace
      v-else
      :model-value="session.answers.value"
      @update:model-value="session.answers.value = $event"
      :has-content="Boolean(session.currentQuestion.value)"
      :words="session.currentWords.value"
      :active-index="session.activeWordIndex.value"
      :wrong-indexes="session.wrongIndexes.value"
      :readonly-indexes="session.readonlyIndexes.value"
      :correction-indexes="session.correctionIndexes.value"
      :input-enabled="session.started.value && !session.questionSubmitted.value && !session.submitting.value && !quotaBlocked"
      :wrong-shake-nonce="session.wrongIndexes.value.length"
      :show-input="session.started.value && !session.questionSubmitted.value"
      :show-inline-answer="session.questionSubmitted.value"
      :answer-preview-visible="answerPreviewVisible"
      :answer-items="answerItems"
      :answer-chinese-text="session.hintText.value"
      answer-overall-phonetic=""
      :phonetic-mode="phoneticMode"
      :answer-sentence-text="session.answerText.value"
      :answer-grammar-units="[]"
      :answer-display-style="answerDisplayStyle"
      :hint-text="session.hintText.value"
      :show-hint="session.started.value && !session.questionSubmitted.value"
      empty-text="今日任务已完成。"
      :show-prev="false"
      :show-next="session.questionSubmitted.value && session.currentIndex.value < session.questions.value.length - 1"
      :show-toggle-answer="session.started.value"
      :show-submit="session.started.value"
      @input-word="handleInputWord"
      @submit-word="submitAnswer"
      @space-word="session.onSpaceWord"
      @backspace-empty="session.onBackspaceEmpty"
      @activate-word="session.setActiveWord"
      @request-start="startReview"
      @next="nextQuestion"
      @replay="replaySentence"
      @toggle-answer="toggleAnswer"
      @submit="submitAnswer"
    >
      <template #after-answer>
        <div v-if="feedbackText" class="review-feedback" :class="{ success: session.questionSubmitted.value }">
          <Icon :icon="session.questionSubmitted.value ? 'solar:check-circle-bold-duotone' : 'solar:danger-triangle-bold-duotone'" />
          {{ feedbackText }}
        </div>
      </template>
    </PracticeWorkspace>

    <div v-if="!session.loading.value && !session.empty.value && !session.completed.value && !session.started.value" class="modal modal-open">
      <div class="modal-box flex max-h-[min(720px,calc(100vh-64px))] w-11/12 max-w-2xl flex-col overflow-hidden rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
        <div class="border-b border-base-300 px-5 py-4 md:px-6">
          <h3 class="text-xl font-black tracking-tight md:text-2xl">今日智能复习</h3>
          <p class="mt-1 text-sm text-base-content/55">固定使用听写模式，体验与正常练习一致。</p>
        </div>
        <div class="grid grid-cols-3 gap-3 px-5 py-6 md:px-6">
          <div class="rounded-xl bg-base-200 p-4 text-center"><strong class="text-2xl">{{ session.questions.value.length }}</strong><span class="mt-1 block text-xs text-base-content/50">练习题目</span></div>
          <div class="rounded-xl bg-base-200 p-4 text-center"><strong class="text-2xl">{{ session.originalItemCount.value }}</strong><span class="mt-1 block text-xs text-base-content/50">复习项目</span></div>
          <div class="rounded-xl bg-base-200 p-4 text-center"><strong class="text-2xl">听写</strong><span class="mt-1 block text-xs text-base-content/50">练习模式</span></div>
        </div>
        <div class="flex justify-end border-t border-base-300 px-5 py-4 md:px-6">
          <button type="button" class="btn btn-primary rounded-lg px-7" @click="startReview">开始练习</button>
        </div>
      </div>
      <div class="modal-backdrop bg-black/50"></div>
    </div>

    <div v-if="exitPromptVisible" class="modal modal-open">
      <div class="modal-box w-11/12 max-w-lg rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
        <div class="border-b border-base-300 px-5 py-4"><h3 class="text-xl font-black">暂停复习</h3></div>
        <div class="px-5 py-5">
          <p class="text-sm leading-7 text-base-content/68">当前进度已自动保存，下次进入会继续未完成内容。</p>
          <div class="mt-5 flex justify-end gap-3">
            <button type="button" class="btn btn-ghost rounded-lg" @click="exitPromptVisible = false">继续练习</button>
            <button type="button" class="btn btn-primary rounded-lg" @click="goBack">返回复习本</button>
          </div>
        </div>
      </div>
      <div class="modal-backdrop bg-black/50"></div>
    </div>

    <div v-if="session.completed.value" class="practice-summary-mask">
      <section class="practice-summary-modal">
        <header class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <span class="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-2xl text-primary"><Icon icon="solar:diploma-verified-bold-duotone" /></span>
            <div><h2 class="text-2xl font-black">复习结算</h2><p class="text-sm text-base-content/55">需要巩固的项目已重新安排。</p></div>
          </div>
          <button type="button" class="btn btn-ghost rounded-lg" @click="goBack">返回复习本</button>
        </header>
        <div class="mt-6 grid gap-3 sm:grid-cols-5">
          <div class="rounded-xl bg-base-200 p-4"><span class="text-xs text-base-content/50">完成题目</span><strong class="mt-2 block text-2xl">{{ session.originalQuestionCount.value }}</strong></div>
          <div class="rounded-xl bg-base-200 p-4"><span class="text-xs text-base-content/50">复习项目</span><strong class="mt-2 block text-2xl">{{ session.originalItemCount.value }}</strong></div>
          <div class="rounded-xl bg-success/10 p-4 text-success"><span class="text-xs">首次通过</span><strong class="mt-2 block text-2xl">{{ session.firstPassCount.value }}</strong></div>
          <div class="rounded-xl bg-warning/10 p-4 text-warning"><span class="text-xs">需再巩固</span><strong class="mt-2 block text-2xl">{{ session.reinforceCount.value }}</strong></div>
          <div class="rounded-xl bg-primary/10 p-4 text-primary"><span class="text-xs">本轮用时</span><strong class="mt-2 block text-2xl">{{ formatTime(session.totalPracticeSeconds.value) }}</strong></div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.practice-stage {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  align-items: center;
}

.review-feedback {
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: 10px;
  padding: 9px 12px;
  color: var(--color-error);
  background: color-mix(in srgb, var(--color-error) 10%, transparent);
  font-size: 13px;
  font-weight: 700;
}

.review-feedback.success {
  color: var(--color-success);
  background: color-mix(in srgb, var(--color-success) 10%, transparent);
}
</style>
