<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useAuth } from '../composables/useAuth';
import { useFontPreference, type AppFontFamily } from '../composables/useFontPreference';
import { usePronunciationPreference } from '../composables/usePronunciationPreference';
import { useTheme, type ThemeMode } from '../composables/useTheme';
import { getTtsAudioUrl } from '../composables/useTtsCache';

type SettingsSection = 'answer' | 'pronunciation' | 'appearance';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const { currentUser, saveProfile } = useAuth();
const { themeMode, setThemeMode } = useTheme();
const { fontFamily, setFontFamily } = useFontPreference();
const { pronunciation, setPronunciationPreference } = usePronunciationPreference();

const activeSection = ref<SettingsSection>('answer');
const message = ref('');
const messageType = ref<'success' | 'error'>('success');
const hydratingForms = ref(false);
const previewingVoice = ref(false);

const answerForm = ref({
  ignoreCase: true,
  ignorePersonNames: false,
  autoShowAnswerAfter: 3 as number | null,
  autoAddReviewAfter: null as number | null,
});

const pronunciationForm = ref({
  ttsVoice: 'us_female' as
    | 'us_female'
    | 'us_male'
    | 'us_child'
    | 'uk_female'
    | 'uk_male'
    | 'uk_child',
  ttsRate: 1,
  ttsVolume: 100,
});

const sections: Array<{ key: SettingsSection; label: string; icon: string; description: string }> = [
  { key: 'answer', label: '答题', icon: 'solar:pen-2-linear', description: '判题与记录' },
  { key: 'pronunciation', label: '发音', icon: 'solar:volume-loud-linear', description: '音色与试听' },
  { key: 'appearance', label: '外观', icon: 'solar:pallete-2-linear', description: '主题与界面' },
];

const pronunciationOptions = [
  { label: '美式女声', value: 'us_female', accent: '美式' },
  { label: '美式男声', value: 'us_male', accent: '美式' },
  { label: '儿童美式', value: 'us_child', accent: '美式' },
  { label: '英式女声', value: 'uk_female', accent: '英式' },
  { label: '英式男声', value: 'uk_male', accent: '英式' },
  { label: '儿童英式', value: 'uk_child', accent: '英式' },
] as const;

const themeOptions: Array<{ label: string; value: ThemeMode; description: string }> = [
  { label: '明亮模式', value: 'light', description: '适合白天使用，界面更清爽。' },
  { label: '暗黑模式', value: 'dark', description: '适合夜间练习，减少刺眼感。' },
  { label: '跟随系统', value: 'system', description: '自动跟随设备外观切换。' },
];

const fontOptions: Array<{ label: string; value: AppFontFamily; description: string }> = [
  { label: '系统字体', value: 'system', description: '使用系统默认字体，阅读最稳定。' },
  { label: 'AnonymousPro', value: 'anonymouspro', description: '更有代码感和英文练习氛围。' },
];

const fontPreviewStyle = computed(() => ({
  fontFamily:
    fontFamily.value === 'anonymouspro'
      ? '"Anonymous Pro", "Songti SC", "STSong", "Noto Serif CJK SC", "Microsoft YaHei", monospace'
      : '"Songti SC", "STSong", "Noto Serif CJK SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif',
}));

const thresholdOptions = [
  { label: '从不', value: null },
  { label: '错误1次后', value: 1 },
  { label: '错误2次后', value: 2 },
  { label: '错误3次后', value: 3 },
  { label: '错误4次后', value: 4 },
  { label: '错误5次后', value: 5 },
];

const currentVoiceLabel = computed(
  () => pronunciationOptions.find((item) => item.value === pronunciationForm.value.ttsVoice)?.label ?? '美式女声',
);

const subtitle = computed(() => {
  if (activeSection.value === 'appearance') return '主题偏好只保存在当前浏览器';
  if (activeSection.value === 'pronunciation') return `当前发音人：${currentVoiceLabel.value}`;
  return answerForm.value.ignoreCase ? '当前将忽略大小写' : '当前将严格区分大小写';
});

let previewAudio: HTMLAudioElement | null = null;
let answerSaveTimer: number | undefined;
let pronunciationSaveTimer: number | undefined;

function syncFormsFromUser() {
  answerForm.value = {
    ignoreCase: currentUser.value?.ignoreCase ?? true,
    ignorePersonNames: currentUser.value?.ignorePersonNames ?? false,
    autoShowAnswerAfter: currentUser.value?.autoShowAnswerAfter ?? 3,
    autoAddReviewAfter: currentUser.value?.autoAddReviewAfter ?? null,
  };
  pronunciationForm.value = {
    ttsVoice: pronunciation.value.ttsVoice,
    ttsRate: pronunciation.value.ttsRate,
    ttsVolume: pronunciation.value.ttsVolume,
  };
}

watch(
  () => props.open,
  (open) => {
    if (!open) {
      stopPreview();
      return;
    }
    message.value = '';
    activeSection.value = 'answer';
    hydratingForms.value = true;
    syncFormsFromUser();
    window.setTimeout(() => {
      hydratingForms.value = false;
    }, 0);
  },
  { immediate: true },
);

function setMessage(type: 'success' | 'error', text: string) {
  messageType.value = type;
  message.value = text;
  window.setTimeout(() => {
    if (message.value === text) {
      message.value = '';
    }
  }, 1600);
}

async function submitAnswerSettings() {
  try {
    await saveProfile({
      ignoreCase: answerForm.value.ignoreCase,
      ignorePersonNames: answerForm.value.ignorePersonNames,
      autoShowAnswerAfter: answerForm.value.autoShowAnswerAfter,
      autoAddReviewAfter: answerForm.value.autoAddReviewAfter,
    });
    setMessage('success', '答题设置已保存');
  } catch (error: any) {
    setMessage('error', error?.response?.data?.message || '保存失败，请稍后重试');
  }
}

async function submitPronunciationSettings(options: { silent?: boolean } = {}) {
  setPronunciationPreference({
    ttsVoice: pronunciationForm.value.ttsVoice,
    ttsRate: pronunciationForm.value.ttsRate,
    ttsVolume: pronunciationForm.value.ttsVolume,
  });
  if (!options.silent) {
    setMessage('success', '发音设置已保存');
  }
}

function scheduleAnswerSave() {
  window.clearTimeout(answerSaveTimer);
  answerSaveTimer = window.setTimeout(() => {
    void submitAnswerSettings();
  }, 180);
}

function schedulePronunciationSave() {
  window.clearTimeout(pronunciationSaveTimer);
  pronunciationSaveTimer = window.setTimeout(() => {
    void submitPronunciationSettings();
  }, 260);
}

watch(
  () => ({
    ignoreCase: answerForm.value.ignoreCase,
    ignorePersonNames: answerForm.value.ignorePersonNames,
    autoShowAnswerAfter: answerForm.value.autoShowAnswerAfter,
    autoAddReviewAfter: answerForm.value.autoAddReviewAfter,
  }),
  () => {
    if (!props.open || hydratingForms.value) return;
    scheduleAnswerSave();
  },
  { deep: true },
);

watch(
  () => ({
    ttsVoice: pronunciationForm.value.ttsVoice,
    ttsRate: pronunciationForm.value.ttsRate,
    ttsVolume: pronunciationForm.value.ttsVolume,
  }),
  () => {
    if (!props.open || hydratingForms.value) return;
    schedulePronunciationSave();
  },
  { deep: true },
);

function stopPreview() {
  previewingVoice.value = false;
  previewAudio?.pause();
  previewAudio = null;
}

async function previewVoice() {
  if (previewingVoice.value) {
    stopPreview();
    return;
  }

  previewingVoice.value = true;
  try {
    window.clearTimeout(pronunciationSaveTimer);
    await submitPronunciationSettings({ silent: true });

    const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
    const audioUrl = await getTtsAudioUrl(apiBase, 'Hello! Nice to meet you.', {
      voice: pronunciationForm.value.ttsVoice,
      rate: pronunciationForm.value.ttsRate,
      volume: pronunciationForm.value.ttsVolume,
    });
    previewAudio?.pause();
    previewAudio = new Audio(audioUrl);
    previewAudio.preload = 'auto';
    previewAudio.playbackRate = Math.max(0.5, Math.min(2, pronunciationForm.value.ttsRate || 1));
    previewAudio.volume = Math.max(0, Math.min(1, (pronunciationForm.value.ttsVolume || 0) / 100));
    previewAudio.onended = () => {
      previewingVoice.value = false;
    };
    previewAudio.onerror = () => {
      previewingVoice.value = false;
      setMessage('error', '试听失败，请稍后再试');
    };
    await previewAudio.play();
  } catch (error: any) {
    previewingVoice.value = false;
    setMessage('error', error?.response?.data?.message || error?.message || '试听失败，请稍后再试');
  }
}

function closeModal() {
  stopPreview();
  emit('close');
}

onBeforeUnmount(() => {
  window.clearTimeout(answerSaveTimer);
  window.clearTimeout(pronunciationSaveTimer);
  stopPreview();
});
</script>

<template>
  <div v-if="open" class="modal modal-open">
    <div class="modal-box h-[560px] w-11/12 max-w-5xl overflow-hidden rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
      <div class="flex items-center justify-between border-b border-base-300/70 px-6 py-4">
        <div>
          <h3 class="text-2xl font-black tracking-tight">设置</h3>
          <p class="mt-1 text-sm text-base-content/56">{{ subtitle }}</p>
        </div>
        <button
          type="button"
          class="inline-flex h-9 w-9 items-center justify-center rounded-full text-base-content/68 transition hover:bg-base-200 hover:text-base-content"
          @click="closeModal"
        >
          <Icon icon="mdi:close" class="text-xl" />
        </button>
      </div>

      <div class="grid h-[calc(560px-73px)] gap-0 overflow-hidden md:grid-cols-[220px_minmax(0,1fr)]">
        <aside class="border-b border-base-300/70 bg-base-200/35 p-4 md:border-b-0 md:border-r md:p-5">
          <div class="space-y-2">
            <button
              v-for="section in sections"
              :key="section.key"
              type="button"
              class="flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition"
              :class="
                activeSection === section.key
                  ? 'border-primary/30 bg-primary/10 text-base-content'
                  : 'border-transparent bg-transparent text-base-content/70 hover:border-base-300 hover:bg-base-100'
              "
              @click="activeSection = section.key"
            >
              <Icon :icon="section.icon" class="text-lg" :class="activeSection === section.key ? 'text-primary' : 'text-base-content/55'" />
              <span class="min-w-0">
                <span class="block text-sm font-bold">{{ section.label }}</span>
                <span class="block text-xs text-base-content/48">{{ section.description }}</span>
              </span>
            </button>
          </div>
        </aside>

        <section class="relative space-y-6 overflow-y-auto p-5 md:p-6">
          <div v-if="message" class="toast toast-top toast-end z-20">
            <div class="alert min-h-0 rounded-xl py-2 text-sm shadow-lg" :class="messageType === 'success' ? 'alert-success' : 'alert-error'">
              <span>{{ message }}</span>
            </div>
          </div>

          <template v-if="activeSection === 'answer'">
            <div class="space-y-4">
              <div class="rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
                <div class="flex items-start justify-between gap-4">
                  <div class="min-w-0 flex-1">
                    <h4 class="text-base font-bold text-base-content">忽略大小写</h4>
                    <p class="mt-1 text-sm leading-6 text-base-content/58">开启后，判题时会把 Hello 和 hello 视为正确。</p>
                  </div>
                  <input v-model="answerForm.ignoreCase" type="checkbox" class="toggle toggle-primary mt-1" />
                </div>
              </div>

              <div class="rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
                <div class="flex items-start justify-between gap-4">
                  <div>
                    <h4 class="text-base font-bold text-base-content">忽略人名</h4>
                    <p class="mt-1 text-sm leading-6 text-base-content/58">开启后，标注为“人名”的单词会在练习时自动跳过，无需手动输入。</p>
                  </div>
                  <input v-model="answerForm.ignorePersonNames" type="checkbox" class="toggle toggle-primary mt-1" />
                </div>
              </div>

              <div class="rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
                <h4 class="text-base font-bold text-base-content">自动显示答案</h4>
                <p class="mt-1 text-sm leading-6 text-base-content/58">用户连续答错达到阈值后，自动显示顶部答案卡片。</p>
                <select v-model="answerForm.autoShowAnswerAfter" class="select select-bordered mt-4 w-full rounded-xl">
                  <option :value="null">从不</option>
                  <option v-for="item in thresholdOptions.slice(1)" :key="item.label" :value="item.value">{{ item.label }}</option>
                </select>
              </div>

              <div class="rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
                <h4 class="text-base font-bold text-base-content">记录到复习本</h4>
                <p class="mt-1 text-sm leading-6 text-base-content/58">用户连续答错达到阈值后，会自动把当前句子加入复习本。</p>
                <select v-model="answerForm.autoAddReviewAfter" class="select select-bordered mt-4 w-full rounded-xl">
                  <option :value="null">从不</option>
                  <option v-for="item in thresholdOptions.slice(1)" :key="item.label" :value="item.value">{{ item.label }}</option>
                </select>
              </div>
            </div>
          </template>

          <template v-else-if="activeSection === 'pronunciation'">
            <div class="space-y-4">
              <div class="rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
                <div class="flex items-start justify-between gap-4">
                  <div>
                    <h4 class="text-base font-bold text-base-content">发音人</h4>
                    <p class="mt-1 text-sm leading-6 text-base-content/58">选择练习页默认使用的朗读音色。试听会朗读 “Hello! Nice to meet you.”。</p>
                  </div>
                  <button
                    type="button"
                    class="btn btn-circle btn-ghost btn-sm mt-1"
                    :class="previewingVoice ? 'text-primary' : ''"
                    @click="previewVoice"
                  >
                    <Icon :icon="previewingVoice ? 'svg-spinners:3-dots-bounce' : 'solar:volume-loud-linear'" class="text-lg" />
                  </button>
                </div>

                <select v-model="pronunciationForm.ttsVoice" class="select select-bordered mt-4 w-full rounded-xl">
                  <option v-for="item in pronunciationOptions" :key="item.value" :value="item.value">
                    {{ item.label }}
                  </option>
                </select>
              </div>

              <div class="rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
                <div class="grid gap-4">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0 flex-1">
                      <h4 class="text-base font-bold text-base-content">发音人语速</h4>
                      <p class="mt-1 text-sm leading-6 text-base-content/58">范围 0.5 - 2，默认 1。</p>
                    </div>
                    <span class="badge badge-outline rounded-full px-3 py-3 text-sm font-semibold">{{ pronunciationForm.ttsRate.toFixed(1) }}x</span>
                  </div>
                  <input
                    v-model.number="pronunciationForm.ttsRate"
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.1"
                    class="range range-primary mt-1 block w-full"
                  />
                  <div class="flex w-full justify-between text-xs text-base-content/45">
                    <span>0.5</span>
                    <span>1.0</span>
                    <span>1.5</span>
                    <span>2.0</span>
                  </div>
                </div>
              </div>

              <div class="rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
                <div class="grid gap-4">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0 flex-1">
                      <h4 class="text-base font-bold text-base-content">发音人音量</h4>
                      <p class="mt-1 text-sm leading-6 text-base-content/58">范围 0 - 100，默认 100。</p>
                    </div>
                    <span class="badge badge-outline rounded-full px-3 py-3 text-sm font-semibold">{{ pronunciationForm.ttsVolume }}</span>
                  </div>
                  <input
                    v-model.number="pronunciationForm.ttsVolume"
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    class="range range-primary mt-1 block w-full"
                  />
                  <div class="flex w-full justify-between text-xs text-base-content/45">
                    <span>0</span>
                    <span>25</span>
                    <span>50</span>
                    <span>75</span>
                    <span>100</span>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="flex items-start justify-between gap-4">
              <div>
                <p class="text-xs uppercase tracking-[0.28em] text-base-content/40">Appearance</p>
                <h4 class="mt-2 text-2xl font-black tracking-tight text-base-content">外观</h4>
                <p class="mt-2 text-sm leading-6 text-base-content/65">主题选择只保存在当前浏览器，不写入账号资料。</p>
              </div>
              <span class="badge badge-primary rounded-full border-none px-4 py-4 text-sm text-primary-content">
                {{ themeMode === 'system' ? '跟随系统' : themeMode === 'dark' ? '暗黑' : '明亮' }}
              </span>
            </div>

            <div class="grid gap-2 sm:grid-cols-3">
              <button
                v-for="item in themeOptions"
                :key="item.value"
                type="button"
                class="rounded-[1rem] border px-4 py-3 text-left transition"
                :class="
                  themeMode === item.value
                    ? 'border-primary bg-primary/10 shadow-sm'
                    : 'border-base-300/70 bg-base-200/35 hover:border-primary/35 hover:bg-base-100'
                "
                @click="setThemeMode(item.value)"
              >
                <div class="flex items-center justify-between gap-3">
                  <span class="text-sm font-bold text-base-content">{{ item.label }}</span>
                  <span
                    class="inline-flex h-5 w-5 items-center justify-center rounded-full border-2 text-[10px]"
                    :class="themeMode === item.value ? 'border-primary bg-primary text-primary-content' : 'border-base-300 bg-base-100 text-transparent'"
                  >
                    ●
                  </span>
                </div>
                <p class="mt-1 text-xs leading-5 text-base-content/58">{{ item.description }}</p>
              </button>
            </div>

            <div class="rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
              <div class="flex items-start justify-between gap-4">
                <div>
                  <h4 class="text-base font-bold text-base-content">字体</h4>
                  <p class="mt-1 text-sm leading-6 text-base-content/58">默认使用系统字体，你也可以切换到 AnonymousPro。</p>
                </div>
                <span class="badge badge-outline rounded-full px-3 py-3 text-sm font-semibold">
                  {{ fontFamily === 'anonymouspro' ? 'AnonymousPro' : '系统字体' }}
                </span>
              </div>

              <div class="mt-4 grid gap-2 sm:grid-cols-2">
                <button
                  v-for="item in fontOptions"
                  :key="item.value"
                  type="button"
                  class="btn h-auto min-h-0 justify-between rounded-[0.95rem] border border-base-300 bg-base-100 px-4 py-3 text-left normal-case hover:border-primary/40 hover:bg-base-100"
                  :class="fontFamily === item.value ? '!border-primary bg-primary/10 shadow-sm' : ''"
                  @click="setFontFamily(item.value)"
                >
                  <span>
                    <span class="block text-sm font-bold text-base-content">{{ item.label }}</span>
                    <span class="mt-1 block whitespace-normal text-xs leading-5 text-base-content/58">{{ item.description }}</span>
                  </span>
                  <span
                    class="inline-flex h-5 w-5 items-center justify-center rounded-full border-2 text-[10px]"
                    :class="fontFamily === item.value ? 'border-primary bg-primary text-primary-content' : 'border-base-300 bg-base-100 text-transparent'"
                  >
                    ●
                  </span>
                </button>
              </div>

              <div class="mt-4 rounded-[0.95rem] border border-base-300/70 bg-base-100 px-4 py-3">
                <p class="text-xs uppercase tracking-[0.24em] text-base-content/36">Preview</p>
                <p class="mt-2 text-lg text-base-content" :style="fontPreviewStyle">Hello! Nice to meet you.</p>
              </div>
            </div>
          </template>
        </section>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop">
      <button type="button" @click="closeModal">关闭</button>
    </form>
  </div>
</template>
