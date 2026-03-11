<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, ref, watch } from 'vue';
import { useAuth } from '../composables/useAuth';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const { currentUser, saveProfile } = useAuth();
const saving = ref(false);
const message = ref('');
const messageType = ref<'success' | 'error'>('success');
const form = ref({
  ignoreCase: true,
  ignorePersonNames: false,
  autoShowAnswerAfter: null as number | null,
  autoAddReviewAfter: null as number | null,
});

const thresholdOptions = [
  { label: '从不', value: null },
  { label: '错误1次后', value: 1 },
  { label: '错误2次后', value: 2 },
  { label: '错误3次后', value: 3 },
  { label: '错误4次后', value: 4 },
  { label: '错误5次后', value: 5 },
];

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    message.value = '';
    form.value = {
      ignoreCase: currentUser.value?.ignoreCase ?? true,
      ignorePersonNames: currentUser.value?.ignorePersonNames ?? false,
      autoShowAnswerAfter: currentUser.value?.autoShowAnswerAfter ?? 3,
      autoAddReviewAfter: currentUser.value?.autoAddReviewAfter ?? null,
    };
  },
  { immediate: true },
);

const subtitle = computed(() => (form.value.ignoreCase ? '当前将忽略大小写' : '当前将严格区分大小写'));

async function submit() {
  saving.value = true;
  message.value = '';

  try {
    await saveProfile({
      ignoreCase: form.value.ignoreCase,
      ignorePersonNames: form.value.ignorePersonNames,
      autoShowAnswerAfter: form.value.autoShowAnswerAfter,
      autoAddReviewAfter: form.value.autoAddReviewAfter,
    });
    messageType.value = 'success';
    message.value = '答题设置已保存';
    window.setTimeout(() => emit('close'), 240);
  } catch (error: any) {
    messageType.value = 'error';
    message.value = error?.response?.data?.message || '保存失败，请稍后重试';
  } finally {
    saving.value = false;
  }
}

function closeModal() {
  if (saving.value) return;
  emit('close');
}
</script>

<template>
  <div v-if="open" class="modal modal-open">
    <div class="modal-box w-11/12 max-w-4xl rounded-[1.5rem] border border-base-300 bg-base-100 p-0 shadow-2xl">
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

      <div class="grid min-h-[420px] gap-0 md:grid-cols-[180px_minmax(0,1fr)]">
        <aside class="border-b border-base-300/70 bg-base-200/45 p-4 md:border-b-0 md:border-r">
          <button
            type="button"
            class="flex w-full items-center gap-3 rounded-xl bg-base-100 px-4 py-3 text-left shadow-sm ring-1 ring-primary/18"
          >
            <Icon icon="solar:pen-2-linear" class="text-lg text-primary" />
            <span>
              <span class="block text-sm font-bold text-base-content">答题</span>
              <span class="block text-xs text-base-content/48">练习判题与记录</span>
            </span>
          </button>
        </aside>

        <section class="space-y-6 p-5 md:p-6">
          <div v-if="message" class="alert text-sm" :class="messageType === 'success' ? 'alert-success' : 'alert-error'">
            <span>{{ message }}</span>
          </div>

          <div class="space-y-3 rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h4 class="text-base font-bold text-base-content">忽略大小写</h4>
                <p class="mt-1 text-sm leading-6 text-base-content/58">开启后，判题时会把 Hello 和 hello 视为正确。</p>
              </div>
              <input v-model="form.ignoreCase" type="checkbox" class="toggle toggle-primary mt-1" />
            </div>
          </div>

          <div class="space-y-3 rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h4 class="text-base font-bold text-base-content">忽略人名</h4>
                <p class="mt-1 text-sm leading-6 text-base-content/58">开启后，AI 标注为人名的单词会在练习中自动跳过。</p>
              </div>
              <input v-model="form.ignorePersonNames" type="checkbox" class="toggle toggle-primary mt-1" />
            </div>
          </div>

          <div class="space-y-3 rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
            <div>
              <h4 class="text-base font-bold text-base-content">自动显示答案</h4>
              <p class="mt-1 text-sm leading-6 text-base-content/58">用户连续答错达到阈值后，自动显示顶部答案卡片。</p>
            </div>
            <select v-model="form.autoShowAnswerAfter" class="select select-bordered w-full rounded-xl">
              <option :value="null">从不</option>
              <option v-for="item in thresholdOptions.slice(1)" :key="item.label" :value="item.value">{{ item.label }}</option>
            </select>
          </div>

          <div class="space-y-3 rounded-[1rem] border border-base-300/70 bg-base-200/35 p-4">
            <div>
              <h4 class="text-base font-bold text-base-content">记录到复习本</h4>
              <p class="mt-1 text-sm leading-6 text-base-content/58">用户连续答错达到阈值后，会自动把当前句子加入复习本。</p>
            </div>
            <select v-model="form.autoAddReviewAfter" class="select select-bordered w-full rounded-xl">
              <option :value="null">从不</option>
              <option v-for="item in thresholdOptions.slice(1)" :key="item.label" :value="item.value">{{ item.label }}</option>
            </select>
          </div>

          <div class="flex justify-end gap-3 border-t border-base-300/70 pt-4">
            <button type="button" class="btn btn-ghost rounded-xl px-5" :disabled="saving" @click="closeModal">取消</button>
            <button type="button" class="btn btn-primary rounded-xl px-5" :class="saving ? 'btn-disabled' : ''" @click="submit">
              <span v-if="saving" class="loading loading-spinner loading-sm"></span>
              保存设置
            </button>
          </div>
        </section>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop">
      <button type="button" @click="closeModal">关闭</button>
    </form>
  </div>
</template>
