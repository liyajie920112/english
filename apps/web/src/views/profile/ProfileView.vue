<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import WebShell from '../../components/WebShell.vue';
import { useAuth } from '../../composables/useAuth';

type PresetAvatar = {
  label: string;
  value: string;
};

const { currentUser, saveProfile } = useAuth();

const boyAvatars: PresetAvatar[] = Array.from({ length: 12 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return { label: `男生头像 ${index + 1}`, value: `/avatars/presets/boy-${number}.webp` };
});

const girlAvatars: PresetAvatar[] = Array.from({ length: 12 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return { label: `女生头像 ${index + 1}`, value: `/avatars/presets/girl-${number}.webp` };
});

const avatarGroups = [
  { label: '男生头像', items: boyAvatars },
  { label: '女生头像', items: girlAvatars },
];

const editingBasic = ref(false);
const pickerOpen = ref(false);
const draftName = ref('');
const draftAvatar = ref('');
const savingProfile = ref(false);
const profileMessage = ref('');
const profileMessageType = ref<'success' | 'error'>('success');
let profileMessageTimer: ReturnType<typeof setTimeout> | null = null;

const fallbackAvatar = computed(
  () => `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.value?.name || 'Bird')}&background=005bab&color=fff`,
);
const userAvatar = computed(() => currentUser.value?.avatarUrl || fallbackAvatar.value);
const userName = computed(() => currentUser.value?.name || '学习者');
const userAccount = computed(() => currentUser.value?.phone || '未绑定手机号/邮箱');
const accountStatus = computed(() => (currentUser.value?.phone ? '已绑定' : '未绑定'));
const displayAvatar = computed(() => (editingBasic.value ? draftAvatar.value || fallbackAvatar.value : userAvatar.value));
const draftNameValue = computed(() => draftName.value.trim());
const basicChanged = computed(
  () => draftNameValue.value !== (currentUser.value?.name || '') || (draftAvatar.value || '') !== (currentUser.value?.avatarUrl || ''),
);

watch(
  currentUser,
  (user) => {
    if (editingBasic.value) return;
    draftName.value = user?.name || '';
    draftAvatar.value = user?.avatarUrl || '';
  },
  { immediate: true },
);

function resetDraftFromUser() {
  draftName.value = currentUser.value?.name || '';
  draftAvatar.value = currentUser.value?.avatarUrl || '';
}

function startEditBasic() {
  resetDraftFromUser();
  profileMessage.value = '';
  editingBasic.value = true;
}

function cancelEditBasic() {
  if (savingProfile.value) return;
  resetDraftFromUser();
  profileMessage.value = '';
  editingBasic.value = false;
  pickerOpen.value = false;
}

function openAvatarPicker() {
  if (!editingBasic.value) return;
  profileMessage.value = '';
  pickerOpen.value = true;
}

function closeAvatarPicker() {
  pickerOpen.value = false;
}

function setProfileMessage(type: 'success' | 'error', text: string) {
  if (profileMessageTimer) {
    clearTimeout(profileMessageTimer);
    profileMessageTimer = null;
  }
  profileMessageType.value = type;
  profileMessage.value = text;
  profileMessageTimer = setTimeout(() => {
    profileMessage.value = '';
    profileMessageTimer = null;
  }, 3000);
}

async function submitBasicInfo() {
  if (!draftNameValue.value) {
    setProfileMessage('error', '请输入昵称');
    return;
  }

  savingProfile.value = true;
  profileMessage.value = '';
  try {
    await saveProfile({ name: draftNameValue.value, avatarUrl: draftAvatar.value || undefined });
    setProfileMessage('success', '基本信息已保存');
    editingBasic.value = false;
    pickerOpen.value = false;
  } catch (error: any) {
    setProfileMessage('error', error?.message || error?.response?.data?.message || '保存失败，请稍后重试');
  } finally {
    savingProfile.value = false;
  }
}

onBeforeUnmount(() => {
  if (profileMessageTimer) {
    clearTimeout(profileMessageTimer);
    profileMessageTimer = null;
  }
});
</script>

<template>
  <WebShell active-menu="profile">
    <div class="profile-page">
      <header class="profile-header">
        <h1>个人中心</h1>
      </header>

      <section class="profile-card">
        <div class="profile-card-head profile-card-head-with-action">
          <div class="profile-title-group">
            <span class="profile-head-icon">
              <Icon icon="solar:user-rounded-linear" />
            </span>
            <div>
              <h2>基本信息</h2>
            </div>
          </div>

          <div class="profile-card-actions">
            <template v-if="editingBasic">
              <button type="button" class="profile-ghost-btn" :disabled="savingProfile" @click="cancelEditBasic">取消</button>
              <button type="button" class="profile-primary-btn" :disabled="savingProfile || !basicChanged" @click="submitBasicInfo">
                <span v-if="savingProfile" class="loading loading-spinner loading-xs"></span>
                保存
              </button>
            </template>
            <button v-else type="button" class="profile-edit-btn" @click="startEditBasic">
              <Icon icon="solar:pen-new-square-linear" />
              编辑
            </button>
          </div>
        </div>

        <div class="basic-info">
          <button type="button" class="avatar-button" :class="{ 'is-editing': editingBasic }" aria-label="更换头像" :disabled="!editingBasic" @click="openAvatarPicker">
            <img class="profile-avatar" :src="displayAvatar" alt="用户头像" />
            <span v-if="editingBasic">更换</span>
          </button>
          <div class="basic-info-list">
            <div class="profile-row" :class="{ 'is-editing': editingBasic }">
              <span>昵称</span>
              <input v-if="editingBasic" v-model="draftName" type="text" class="profile-input" placeholder="请输入昵称" maxlength="80" />
              <strong v-else>{{ userName }}</strong>
            </div>
            <div class="profile-row">
              <span>账号</span>
              <strong>{{ userAccount }}</strong>
            </div>
          </div>
        </div>

      </section>

      <section class="profile-card">
        <div class="profile-card-head">
          <span class="profile-head-icon">
            <Icon icon="solar:shield-check-linear" />
          </span>
          <div>
            <h2>账号与安全</h2>
          </div>
        </div>

        <div class="security-list">
          <div class="profile-row">
            <span class="profile-row-label">
              <Icon icon="solar:smartphone-2-linear" />
              手机号
            </span>
            <strong>{{ userAccount }}</strong>
          </div>
          <div class="profile-row">
            <span class="profile-row-label">
              <Icon icon="ri:wechat-line" />
              绑定微信
            </span>
            <strong>未绑定</strong>
          </div>
          <div class="profile-row">
            <span class="profile-row-label">
              <Icon icon="solar:lock-password-linear" />
              密码登录
            </span>
            <strong>已开启</strong>
          </div>
        </div>
      </section>
    </div>

    <Teleport to="body">
      <Transition name="profile-toast">
        <div v-if="profileMessage" class="profile-message-float">
          <div class="alert profile-toast-alert rounded-xl py-2.5 text-sm font-semibold shadow-xl" :class="profileMessageType === 'success' ? 'is-success' : 'is-error'">
            <Icon
              :icon="profileMessageType === 'success' ? 'solar:check-circle-bold-duotone' : 'solar:danger-circle-bold-duotone'"
              class="profile-toast-icon"
            />
            <span>{{ profileMessage }}</span>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <div v-if="pickerOpen" class="avatar-modal-mask" role="presentation" @click.self="closeAvatarPicker">
        <section class="avatar-modal" role="dialog" aria-modal="true" aria-labelledby="avatar-picker-title">
          <button type="button" class="avatar-modal-close" aria-label="关闭头像选择" @click="closeAvatarPicker">
            <Icon icon="solar:close-circle-linear" />
          </button>

          <div class="avatar-modal-head">
            <img class="avatar-preview" :src="displayAvatar" alt="当前头像预览" />
            <div>
              <p class="avatar-eyebrow">AVATAR</p>
              <h2 id="avatar-picker-title">选择头像</h2>
              <p>先选择一个喜欢的小鸟英语头像，回到基本信息后点击保存才会真正生效。</p>
            </div>
          </div>

          <div class="avatar-groups">
            <section v-for="group in avatarGroups" :key="group.label" class="avatar-group">
              <h3>{{ group.label }}</h3>
              <div class="avatar-grid">
                <button
                  v-for="avatar in group.items"
                  :key="avatar.value"
                  type="button"
                  class="avatar-choice"
                  :class="{ 'is-selected': draftAvatar === avatar.value }"
                  :aria-label="avatar.label"
                  :aria-pressed="draftAvatar === avatar.value"
                  @click="draftAvatar = avatar.value"
                >
                  <img :src="avatar.value" :alt="avatar.label" />
                  <Icon v-if="draftAvatar === avatar.value" icon="solar:check-circle-bold" />
                </button>
              </div>
            </section>
          </div>

          <div class="avatar-actions">
            <button type="button" class="avatar-save" @click="closeAvatarPicker">选好了</button>
          </div>
        </section>
      </div>
    </Teleport>
  </WebShell>
</template>

<style scoped>
.profile-page {
  width: min(100%, 960px);
  margin: 0 auto;
  color: var(--color-base-content);
}

.profile-header {
  margin-bottom: 18px;
}

.profile-header h1 {
  font-size: 28px;
  font-weight: 750;
  line-height: 1.2;
  letter-spacing: -0.5px;
}

.profile-card {
  border: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-base-100) 88%, var(--color-base-200));
  padding: 22px;
  box-shadow: 0 14px 34px color-mix(in srgb, var(--color-base-content) 4%, transparent);
}

.profile-card + .profile-card {
  margin-top: 16px;
}

.profile-card-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 18px;
  border-bottom: 1px solid color-mix(in srgb, var(--color-base-content) 7%, transparent);
}

.profile-card-head-with-action {
  justify-content: space-between;
}

.profile-title-group {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
}

.profile-card-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
}

.profile-head-icon {
  display: inline-grid;
  width: 42px;
  height: 42px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  color: var(--color-primary);
  font-size: 22px;
}

.profile-card-head h2 {
  font-size: 19px;
  font-weight: 720;
  line-height: 1.25;
}

.profile-card-head p {
  margin-top: 4px;
  color: color-mix(in srgb, var(--color-base-content) 56%, transparent);
  font-size: 13px;
}

.profile-edit-btn,
.profile-ghost-btn,
.profile-primary-btn {
  display: inline-flex;
  height: 34px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 9px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 740;
  cursor: pointer;
}

.profile-edit-btn,
.profile-ghost-btn {
  border: 1px solid color-mix(in srgb, var(--color-base-content) 9%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 74%, transparent);
  color: var(--color-base-content);
}

.profile-primary-btn {
  border: 1px solid transparent;
  background: var(--color-primary);
  color: var(--color-primary-content);
}

.profile-ghost-btn:disabled,
.profile-primary-btn:disabled {
  cursor: not-allowed;
  opacity: 0.54;
}

.basic-info {
  display: flex;
  align-items: center;
  gap: 22px;
  padding-top: 20px;
}

.avatar-button {
  position: relative;
  flex: 0 0 auto;
  border: 0;
  background: transparent;
  padding: 0;
}

.avatar-button.is-editing {
  cursor: pointer;
}

.avatar-button:not(.is-editing) {
  cursor: default;
}

.profile-avatar {
  width: 88px;
  height: 88px;
  border-radius: 22px;
  object-fit: cover;
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.avatar-button.is-editing:hover .profile-avatar {
  transform: translateY(-1px);
  box-shadow: 0 12px 24px color-mix(in srgb, var(--color-primary) 18%, transparent);
}

.avatar-button span {
  position: absolute;
  right: -8px;
  bottom: -7px;
  border-radius: 999px;
  background: var(--color-primary);
  color: var(--color-primary-content);
  padding: 3px 8px;
  font-size: 11px;
  font-weight: 750;
  box-shadow: 0 8px 18px color-mix(in srgb, var(--color-primary) 28%, transparent);
}

.basic-info-list,
.security-list {
  display: grid;
  flex: 1;
  gap: 10px;
}

.basic-info-list {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.security-list {
  padding-top: 18px;
}

.profile-row {
  display: flex;
  min-height: 46px;
  align-items: flex-start;
  flex-direction: column;
  justify-content: center;
  gap: 16px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-200) 52%, transparent);
  padding: 10px 16px;
}

.profile-row.is-editing {
  padding-right: 16px;
}

.profile-row span {
  color: color-mix(in srgb, var(--color-base-content) 54%, transparent);
  font-size: 13px;
  font-weight: 650;
}

.profile-row-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.profile-row-label svg {
  color: var(--color-primary);
  font-size: 16px;
}

.profile-row strong {
  min-width: 0;
  color: var(--color-base-content);
  font-size: 14px;
  font-weight: 720;
  text-align: left;
  word-break: break-all;
}

.profile-input {
  min-width: 0;
  flex: 1;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 10%, transparent);
  border-radius: 9px;
  background: var(--color-base-100);
  color: var(--color-base-content);
  padding: 7px 10px;
  text-align: left;
  font-size: 14px;
  font-weight: 720;
  outline: none;
}

.profile-input:focus {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 12%, transparent);
}

.profile-message-float {
  position: fixed;
  top: 86px;
  right: 20px;
  z-index: 220;
  width: min(420px, calc(100vw - 24px));
}

.profile-toast-alert {
  border: 1px solid transparent;
  backdrop-filter: blur(6px);
}

.profile-toast-icon {
  font-size: 18px;
  flex: 0 0 auto;
}

.profile-toast-alert.is-success {
  border-color: #b7edd7;
  background: linear-gradient(135deg, #f1fff8, #e6fbf1);
  color: #0f7a52;
}

.profile-toast-alert.is-success .profile-toast-icon {
  color: #10b981;
}

.profile-toast-alert.is-error {
  border-color: #ffd0d0;
  background: linear-gradient(135deg, #fff6f6, #ffebeb);
  color: #b4282f;
}

.profile-toast-alert.is-error .profile-toast-icon {
  color: #ef4444;
}

.profile-toast-enter-active {
  transition: opacity 220ms ease, transform 220ms ease;
}

.profile-toast-leave-active {
  transition: opacity 220ms ease, transform 220ms ease;
}

.profile-toast-enter-from {
  opacity: 0;
  transform: translateY(-14px);
}

.profile-toast-leave-to {
  opacity: 0;
  transform: translateX(26px);
}

.avatar-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, #0f172a 34%, transparent);
  padding: 20px;
}

.avatar-modal {
  position: relative;
  width: min(760px, 100%);
  max-height: min(86vh, 780px);
  overflow: auto;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 9%, transparent);
  border-radius: 24px;
  background: var(--color-base-100);
  padding: 24px;
  box-shadow: 0 26px 80px color-mix(in srgb, #0f172a 22%, transparent);
}

.avatar-modal-close {
  position: absolute;
  top: 18px;
  right: 18px;
  display: inline-grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border: 0;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-base-200) 72%, transparent);
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  cursor: pointer;
  font-size: 20px;
}

.avatar-modal-head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-right: 42px;
}

.avatar-preview {
  width: 78px;
  height: 78px;
  flex: 0 0 auto;
  border-radius: 20px;
  object-fit: cover;
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
}

.avatar-eyebrow {
  color: color-mix(in srgb, var(--color-primary) 70%, var(--color-base-content));
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.24em;
}

.avatar-modal-head h2 {
  margin-top: 5px;
  font-size: 24px;
  font-weight: 780;
  letter-spacing: -0.4px;
}

.avatar-modal-head p:not(.avatar-eyebrow) {
  margin-top: 6px;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  font-size: 13px;
  line-height: 1.65;
}

.avatar-groups {
  display: grid;
  gap: 20px;
  margin-top: 24px;
}

.avatar-group h3 {
  margin-bottom: 10px;
  color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
  font-size: 14px;
  font-weight: 750;
}

.avatar-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
}

.avatar-choice {
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  border: 2px solid transparent;
  border-radius: 18px;
  background: color-mix(in srgb, var(--color-base-200) 66%, transparent);
  cursor: pointer;
  padding: 0;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.avatar-choice:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 24px color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.avatar-choice.is-selected {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-primary) 12%, transparent);
}

.avatar-choice img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-choice svg {
  position: absolute;
  right: 7px;
  bottom: 7px;
  color: var(--color-primary);
  filter: drop-shadow(0 2px 4px color-mix(in srgb, #fff 80%, transparent));
  font-size: 20px;
}

.avatar-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 22px;
}

.avatar-save {
  display: inline-flex;
  height: 40px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: var(--color-primary);
  color: var(--color-primary-content);
  padding: 0 16px;
  font-size: 14px;
  font-weight: 750;
  cursor: pointer;
}

:root[data-theme='dark'] .profile-card,
:root[data-theme='dark'] .avatar-modal {
  background: color-mix(in srgb, var(--color-base-100) 82%, var(--color-base-200));
  border-color: color-mix(in srgb, var(--color-base-content) 10%, transparent);
  box-shadow: none;
}

:root[data-theme='dark'] .profile-toast-alert.is-success {
  border-color: color-mix(in srgb, #34d399 45%, transparent);
  background: color-mix(in srgb, #34d399 16%, var(--color-base-100));
  color: #8ff0cc;
}

:root[data-theme='dark'] .profile-toast-alert.is-success .profile-toast-icon {
  color: #5de2b4;
}

:root[data-theme='dark'] .profile-toast-alert.is-error {
  border-color: color-mix(in srgb, #f87171 46%, transparent);
  background: color-mix(in srgb, #f87171 14%, var(--color-base-100));
  color: #ffb4b4;
}

:root[data-theme='dark'] .profile-toast-alert.is-error .profile-toast-icon {
  color: #ff8a8a;
}

@media (max-width: 640px) {
  .profile-page {
    width: 100%;
  }

  .profile-card,
  .avatar-modal {
    padding: 18px;
  }

  .profile-card-head-with-action,
  .basic-info,
  .avatar-modal-head {
    align-items: flex-start;
    gap: 14px;
  }

  .profile-card-head-with-action {
    flex-direction: column;
  }

  .profile-card-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .profile-avatar {
    width: 72px;
    height: 72px;
    border-radius: 18px;
  }

  .avatar-preview {
    width: 64px;
    height: 64px;
    border-radius: 16px;
  }

  .avatar-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 9px;
  }

  .basic-info-list {
    grid-template-columns: 1fr;
  }

  .profile-row {
    gap: 4px;
    padding: 10px 14px;
  }

  .profile-row strong,
  .profile-input {
    width: 100%;
    text-align: left;
  }
}
</style>
