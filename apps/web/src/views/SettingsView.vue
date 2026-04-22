<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, ref, watch } from 'vue';
import WebShell from '../components/WebShell.vue';
import { useAuth } from '../composables/useAuth';
import { useFontPreference, type AppFontFamily } from '../composables/useFontPreference';
import { useTheme, type ThemeMode } from '../composables/useTheme';

type SettingsSection = 'profile' | 'answer' | 'appearance';

const { themeMode, setThemeMode } = useTheme();
const { fontFamily, setFontFamily } = useFontPreference();
const { currentUser, saveProfile } = useAuth();

const activeSection = ref<SettingsSection>('answer');
const savingProfile = ref(false);
const savingAnswer = ref(false);
const message = ref('');
const messageType = ref<'success' | 'error'>('success');
const profileForm = ref({
  name: '',
  avatarUrl: '',
});
const answerForm = ref({
  ignoreCase: true,
  ignorePersonNames: false,
  autoShowAnswerAfter: 3 as number | null,
  autoAddReviewAfter: null as number | null,
});

const sections: Array<{ key: SettingsSection; label: string; icon: string; description: string }> = [
  { key: 'profile', label: '资料', icon: 'solar:user-circle-linear', description: '昵称与头像' },
  { key: 'answer', label: '答题', icon: 'solar:pen-2-linear', description: '判题与记录' },
  { key: 'appearance', label: '外观', icon: 'solar:pallete-2-linear', description: '主题与界面' },
];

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

watch(
  currentUser,
  (user) => {
    profileForm.value = {
      name: user?.name || '',
      avatarUrl: user?.avatarUrl || '',
    };
    answerForm.value = {
      ignoreCase: user?.ignoreCase ?? true,
      ignorePersonNames: user?.ignorePersonNames ?? false,
      autoShowAnswerAfter: user?.autoShowAnswerAfter ?? 3,
      autoAddReviewAfter: user?.autoAddReviewAfter ?? null,
    };
  },
  { immediate: true },
);

const displayAvatar = computed(
  () =>
    profileForm.value.avatarUrl ||
    currentUser.value?.avatarUrl ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(profileForm.value.name || currentUser.value?.name || 'Bird')}&background=f78631&color=fff`,
);

function setMessage(type: 'success' | 'error', text: string) {
  messageType.value = type;
  message.value = text;
}

async function submitProfile() {
  savingProfile.value = true;
  message.value = '';
  try {
    await saveProfile({
      name: profileForm.value.name,
      avatarUrl: profileForm.value.avatarUrl || undefined,
    });
    setMessage('success', '个人资料已保存');
  } catch (error: any) {
    setMessage('error', error?.response?.data?.message || '保存失败，请稍后重试');
  } finally {
    savingProfile.value = false;
  }
}

async function submitAnswerSettings() {
  savingAnswer.value = true;
  message.value = '';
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
  } finally {
    savingAnswer.value = false;
  }
}
</script>

<template>
  <WebShell active-menu="settings">
    <div class="mx-auto flex w-full max-w-[1320px] flex-col gap-4">
      <section class="app-panel overflow-hidden">
        <div class="grid gap-0 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside class="border-b border-base-300/70 bg-base-200 p-4 lg:border-b-0 lg:border-r lg:p-5">
            <div>
              <h1 class="text-2xl font-black tracking-tight text-base-content">设置</h1>
              <p class="mt-2 text-sm leading-6 text-base-content/58">管理当前账号的资料、答题偏好与界面外观。</p>
            </div>

            <div class="mt-5 grid gap-2">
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

          <section class="p-5 lg:p-6">
            <div v-if="message" class="alert mb-5 text-sm" :class="messageType === 'success' ? 'alert-success' : 'alert-error'">
              <span>{{ message }}</span>
            </div>

            <template v-if="activeSection === 'profile'">
              <div class="flex items-start justify-between gap-4">
                <div>
                  <p class="text-xs uppercase tracking-[0.28em] text-base-content/40">Profile</p>
                  <h2 class="mt-2 text-3xl font-black tracking-tight">账号资料</h2>
                  <p class="mt-2 text-base-content/65">昵称和头像会同步显示在页面右上角及个人信息区域中。</p>
                </div>
              </div>

              <div class="mt-6 flex items-center gap-4 rounded-[1rem] border border-base-300/70 bg-base-200 p-5">
                <div class="avatar">
                  <div class="h-16 w-16 rounded-2xl border border-base-300 bg-base-100">
                    <img :src="displayAvatar" alt="用户头像" class="object-cover" />
                  </div>
                </div>
                <div>
                  <p class="text-lg font-bold">{{ currentUser?.name }}</p>
                  <p class="mt-1 text-sm leading-6 text-base-content/65">{{ currentUser?.phone || '未绑定手机号/邮箱' }}</p>
                </div>
              </div>

              <form class="mt-6 space-y-4" @submit.prevent="submitProfile">
                <label class="form-control w-full">
                  <span class="label pb-2 text-sm font-semibold">用户名</span>
                  <input v-model="profileForm.name" type="text" class="input input-bordered h-12 w-full rounded-xl" placeholder="请输入用户名" />
                </label>
                <label class="form-control w-full">
                  <span class="label pb-2 text-sm font-semibold">头像链接</span>
                  <input v-model="profileForm.avatarUrl" type="url" class="input input-bordered h-12 w-full rounded-xl" placeholder="可选，支持 https://..." />
                </label>
                <button type="submit" class="btn btn-primary h-12 rounded-xl px-6 text-base" :class="savingProfile ? 'btn-disabled' : ''">
                  <span v-if="savingProfile" class="loading loading-spinner loading-sm"></span>
                  保存资料
                </button>
              </form>
            </template>

            <template v-else-if="activeSection === 'answer'">
              <div>
                <p class="text-xs uppercase tracking-[0.28em] text-base-content/40">Answer</p>
                <h2 class="mt-2 text-3xl font-black tracking-tight">答题设置</h2>
                <p class="mt-2 text-base-content/65">控制判题规则、自动显示答案和自动记录到复习本的阈值。</p>
              </div>

              <div class="mt-6 space-y-4">
                <div class="rounded-[1rem] border border-base-300/70 bg-base-200 p-4">
                  <div class="flex items-start justify-between gap-4">
                    <div>
                      <h4 class="text-base font-bold text-base-content">忽略大小写</h4>
                      <p class="mt-1 text-sm leading-6 text-base-content/58">开启后，判题时会把 Hello 和 hello 视为正确。</p>
                    </div>
                    <input v-model="answerForm.ignoreCase" type="checkbox" class="toggle toggle-primary mt-1" />
                  </div>
                </div>

                <div class="rounded-[1rem] border border-base-300/70 bg-base-200 p-4">
                  <div class="flex items-start justify-between gap-4">
                    <div>
                      <h4 class="text-base font-bold text-base-content">忽略人名</h4>
                      <p class="mt-1 text-sm leading-6 text-base-content/58">
                        开启后，标注为“人名”的单词会在练习时自动跳过，无需手动输入。
                      </p>
                    </div>
                    <input v-model="answerForm.ignorePersonNames" type="checkbox" class="toggle toggle-primary mt-1" />
                  </div>
                </div>

                <div class="rounded-[1rem] border border-base-300/70 bg-base-200 p-4">
                  <h4 class="text-base font-bold text-base-content">自动显示答案</h4>
                  <p class="mt-1 text-sm leading-6 text-base-content/58">用户连续答错达到阈值后，自动显示顶部答案卡片。</p>
                  <select v-model="answerForm.autoShowAnswerAfter" class="select select-bordered mt-4 w-full rounded-xl">
                    <option :value="null">从不</option>
                    <option v-for="item in thresholdOptions.slice(1)" :key="item.label" :value="item.value">{{ item.label }}</option>
                  </select>
                </div>

                <div class="rounded-[1rem] border border-base-300/70 bg-base-200 p-4">
                  <h4 class="text-base font-bold text-base-content">记录到复习本</h4>
                  <p class="mt-1 text-sm leading-6 text-base-content/58">用户连续答错达到阈值后，会自动把当前句子加入复习本。</p>
                  <select v-model="answerForm.autoAddReviewAfter" class="select select-bordered mt-4 w-full rounded-xl">
                    <option :value="null">从不</option>
                    <option v-for="item in thresholdOptions.slice(1)" :key="item.label" :value="item.value">{{ item.label }}</option>
                  </select>
                </div>

                <button type="button" class="btn btn-primary h-12 rounded-xl px-6 text-base" :class="savingAnswer ? 'btn-disabled' : ''" @click="submitAnswerSettings">
                  <span v-if="savingAnswer" class="loading loading-spinner loading-sm"></span>
                  保存设置
                </button>
              </div>
            </template>

            <template v-else>
              <div class="flex items-start justify-between gap-4">
                <div>
                  <p class="text-xs uppercase tracking-[0.28em] text-base-content/40">Appearance</p>
                  <h2 class="mt-2 text-3xl font-black tracking-tight">外观</h2>
                  <p class="mt-2 text-base-content/65">主题选择只保存在当前浏览器，不写入账号资料。</p>
                </div>
                <span class="badge badge-primary rounded-full border-none px-4 py-4 text-sm text-primary-content">
                  {{ themeMode === 'system' ? '跟随系统' : themeMode === 'dark' ? '暗黑' : '明亮' }}
                </span>
              </div>

              <div class="mt-6 grid gap-2 sm:grid-cols-3">
                <button
                  v-for="item in themeOptions"
                  :key="item.value"
                  type="button"
                  class="rounded-[1rem] border px-4 py-3 text-left transition"
                  :class="
                    themeMode === item.value
                      ? 'border-primary bg-primary/10 shadow-sm'
                      : 'border-base-300/70 bg-base-200 hover:border-primary/35 hover:bg-base-100'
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

              <div class="mt-4 rounded-[1rem] border border-base-300/70 bg-base-200 p-4">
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
      </section>
    </div>
  </WebShell>
</template>
