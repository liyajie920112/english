<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { sendPhoneCode } from '../api/auth';
import { useAuth } from '../composables/useAuth';

const router = useRouter();
const route = useRoute();
const { loginWithCode, loginWithPassword, registerWithPassword, verifyResetCodeForAccount, resetPasswordForAccount } =
  useAuth();

const mode = ref<'code-login' | 'password-login' | 'register'>('code-login');
const passwordSubMode = ref<'login' | 'verify-code' | 'reset-password'>('login');
const forgotPasswordVisible = ref(false);
const pending = ref(false);
const sendingCodeTarget = ref<'code-login' | 'register' | 'reset-password' | null>(null);
const smsCountdown = ref(0);
const errorMessage = ref('');
const successMessage = ref('');
const agreementConfirmVisible = ref(false);
const agreementConfirmTarget = ref<'code-login' | 'password-login' | 'register' | null>(null);
const agreedCodeLogin = ref(false);
const agreedPasswordLogin = ref(false);
const agreedRegister = ref(false);

const codeLoginForm = ref({
  account: '13800000000',
  code: '123456',
});

const passwordLoginForm = ref({
  account: '13800000000',
  password: '123456',
});

const registerForm = ref({
  account: '',
  code: '',
  password: '',
  confirmPassword: '',
});

const resetPasswordForm = ref({
  account: '',
  code: '',
  resetToken: '',
  password: '',
  confirmPassword: '',
});

const fieldErrors = reactive({
  codeLogin: {
    account: '',
    code: '',
  },
  passwordLogin: {
    account: '',
    password: '',
  },
  register: {
    account: '',
    code: '',
    password: '',
    confirmPassword: '',
  },
  resetVerify: {
    account: '',
    code: '',
  },
  resetPassword: {
    password: '',
    confirmPassword: '',
  },
});

let smsCountdownTimer: ReturnType<typeof setInterval> | null = null;

const redirectTo = computed(() => {
  const redirect = route.query.redirect;
  return typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/';
});

const panelTitle = computed(() => {
  if (mode.value === 'register') return '创建账号';
  return '欢迎回来';
});

const forgotModalTitle = computed(() =>
  passwordSubMode.value === 'verify-code' ? '找回密码 - 验证身份' : '找回密码 - 设置新密码',
);

function openAgreementConfirm(target: 'code-login' | 'password-login' | 'register') {
  agreementConfirmTarget.value = target;
  agreementConfirmVisible.value = true;
}

function switchMode(nextMode: 'code-login' | 'password-login' | 'register') {
  mode.value = nextMode;
  clearAllFieldErrors();
  errorMessage.value = '';
  successMessage.value = '';
  passwordSubMode.value = 'login';
  forgotPasswordVisible.value = false;
}

function isPhoneAccount(value: string) {
  return /^1\d{10}$/.test(value);
}

function isEmailAccount(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function clearAllFieldErrors() {
  fieldErrors.codeLogin.account = '';
  fieldErrors.codeLogin.code = '';
  fieldErrors.passwordLogin.account = '';
  fieldErrors.passwordLogin.password = '';
  fieldErrors.register.account = '';
  fieldErrors.register.code = '';
  fieldErrors.register.password = '';
  fieldErrors.register.confirmPassword = '';
  fieldErrors.resetVerify.account = '';
  fieldErrors.resetVerify.code = '';
  fieldErrors.resetPassword.password = '';
  fieldErrors.resetPassword.confirmPassword = '';
}

function validateAccount(account: string) {
  if (!account.trim()) return '请输入手机号或邮箱';
  if (!isPhoneAccount(account.trim()) && !isEmailAccount(account.trim())) {
    return '请输入正确的手机号或邮箱';
  }
  return '';
}

function applyCodeLoginError(message: string) {
  if (message.includes('验证码')) {
    fieldErrors.codeLogin.code = message;
    return;
  }
  fieldErrors.codeLogin.account = message;
}

function applyPasswordLoginError(message: string) {
  if (message.includes('密码')) {
    fieldErrors.passwordLogin.password = message;
    return;
  }
  fieldErrors.passwordLogin.account = message;
}

function applyRegisterError(message: string) {
  if (message.includes('验证码')) {
    fieldErrors.register.code = message;
    return;
  }
  if (message.includes('密码不一致')) {
    fieldErrors.register.confirmPassword = message;
    return;
  }
  if (message.includes('密码')) {
    fieldErrors.register.password = message;
    return;
  }
  fieldErrors.register.account = message;
}

function applyResetVerifyError(message: string) {
  if (message.includes('验证码')) {
    fieldErrors.resetVerify.code = message;
    return;
  }
  fieldErrors.resetVerify.account = message;
}

function applyResetPasswordError(message: string) {
  if (message.includes('密码不一致')) {
    fieldErrors.resetPassword.confirmPassword = message;
    return;
  }
  fieldErrors.resetPassword.password = message;
}

async function doSubmitCodeLogin() {
  clearAllFieldErrors();
  const accountError = validateAccount(codeLoginForm.value.account);
  if (accountError) {
    fieldErrors.codeLogin.account = accountError;
    return;
  }
  if (!codeLoginForm.value.code.trim()) {
    fieldErrors.codeLogin.code = '请输入验证码';
    return;
  }

  pending.value = true;
  errorMessage.value = '';
  successMessage.value = '';
  try {
    await loginWithCode(codeLoginForm.value.account, codeLoginForm.value.code);
    router.replace(redirectTo.value);
  } catch (error: any) {
    const message = error?.response?.data?.message || '登录失败，请检查手机号/邮箱和验证码';
    errorMessage.value = message;
    applyCodeLoginError(message);
  } finally {
    pending.value = false;
  }
}

async function doSubmitPasswordLogin() {
  clearAllFieldErrors();
  const accountError = validateAccount(passwordLoginForm.value.account);
  if (accountError) {
    fieldErrors.passwordLogin.account = accountError;
    return;
  }
  if (!passwordLoginForm.value.password.trim()) {
    fieldErrors.passwordLogin.password = '请输入密码';
    return;
  }

  pending.value = true;
  errorMessage.value = '';
  successMessage.value = '';
  try {
    await loginWithPassword(passwordLoginForm.value.account, passwordLoginForm.value.password);
    router.replace(redirectTo.value);
  } catch (error: any) {
    const message = error?.response?.data?.message || '登录失败，请检查手机号/邮箱和密码';
    errorMessage.value = message;
    applyPasswordLoginError(message);
  } finally {
    pending.value = false;
  }
}

async function doSubmitRegister() {
  clearAllFieldErrors();
  const accountError = validateAccount(registerForm.value.account);
  if (accountError) {
    fieldErrors.register.account = accountError;
    return;
  }
  if (!registerForm.value.code.trim()) {
    fieldErrors.register.code = '请输入验证码';
    return;
  }
  if (!registerForm.value.password.trim()) {
    fieldErrors.register.password = '请输入密码';
    return;
  }
  if (registerForm.value.password.length < 6) {
    fieldErrors.register.password = '密码长度不能少于6位';
    return;
  }
  if (!registerForm.value.confirmPassword.trim()) {
    fieldErrors.register.confirmPassword = '请确认密码';
    return;
  }
  if (registerForm.value.password !== registerForm.value.confirmPassword) {
    fieldErrors.register.confirmPassword = '两次输入的密码不一致';
    return;
  }

  pending.value = true;
  errorMessage.value = '';
  successMessage.value = '';
  try {
    await registerWithPassword({
      account: registerForm.value.account,
      code: registerForm.value.code,
      password: registerForm.value.password,
      confirmPassword: registerForm.value.confirmPassword,
    });
    router.replace(redirectTo.value);
  } catch (error: any) {
    const message = error?.response?.data?.message || '注册失败，请稍后重试';
    errorMessage.value = message;
    applyRegisterError(message);
  } finally {
    pending.value = false;
  }
}

async function submitCodeLogin() {
  if (!agreedCodeLogin.value) {
    openAgreementConfirm('code-login');
    return;
  }
  await doSubmitCodeLogin();
}

async function submitPasswordLogin() {
  if (!agreedPasswordLogin.value) {
    openAgreementConfirm('password-login');
    return;
  }
  await doSubmitPasswordLogin();
}

async function submitRegister() {
  if (!agreedRegister.value) {
    openAgreementConfirm('register');
    return;
  }
  await doSubmitRegister();
}

function openForgotPassword() {
  clearAllFieldErrors();
  errorMessage.value = '';
  successMessage.value = '';
  forgotPasswordVisible.value = true;
  passwordSubMode.value = 'verify-code';
  resetPasswordForm.value.account = passwordLoginForm.value.account.trim();
  resetPasswordForm.value.code = '';
  resetPasswordForm.value.resetToken = '';
  resetPasswordForm.value.password = '';
  resetPasswordForm.value.confirmPassword = '';
}

function closeForgotPasswordModal() {
  forgotPasswordVisible.value = false;
  passwordSubMode.value = 'login';
  clearAllFieldErrors();
}

async function submitResetCodeVerify() {
  clearAllFieldErrors();
  const accountError = validateAccount(resetPasswordForm.value.account);
  if (accountError) {
    fieldErrors.resetVerify.account = accountError;
    return;
  }
  if (!resetPasswordForm.value.code.trim()) {
    fieldErrors.resetVerify.code = '请输入验证码';
    return;
  }

  pending.value = true;
  errorMessage.value = '';
  successMessage.value = '';
  try {
    const payload = await verifyResetCodeForAccount(resetPasswordForm.value.account, resetPasswordForm.value.code);
    resetPasswordForm.value.resetToken = payload.resetToken;
    passwordSubMode.value = 'reset-password';
    successMessage.value = '验证码已验证，请设置新密码';
  } catch (error: any) {
    const message = error?.response?.data?.message || '验证码校验失败，请重试';
    errorMessage.value = message;
    applyResetVerifyError(message);
  } finally {
    pending.value = false;
  }
}

async function submitResetPassword() {
  clearAllFieldErrors();
  if (!resetPasswordForm.value.password.trim()) {
    fieldErrors.resetPassword.password = '请输入新密码';
    return;
  }
  if (resetPasswordForm.value.password.length < 6) {
    fieldErrors.resetPassword.password = '密码长度不能少于6位';
    return;
  }
  if (!resetPasswordForm.value.confirmPassword.trim()) {
    fieldErrors.resetPassword.confirmPassword = '请确认新密码';
    return;
  }
  if (resetPasswordForm.value.password !== resetPasswordForm.value.confirmPassword) {
    fieldErrors.resetPassword.confirmPassword = '两次输入的密码不一致';
    return;
  }

  pending.value = true;
  errorMessage.value = '';
  successMessage.value = '';
  try {
    await resetPasswordForAccount({
      account: resetPasswordForm.value.account,
      resetToken: resetPasswordForm.value.resetToken,
      password: resetPasswordForm.value.password,
      confirmPassword: resetPasswordForm.value.confirmPassword,
    });
    passwordLoginForm.value.account = resetPasswordForm.value.account;
    passwordLoginForm.value.password = '';
    closeForgotPasswordModal();
    successMessage.value = '密码重置成功，请使用新密码登录';
  } catch (error: any) {
    const message = error?.response?.data?.message || '重置密码失败，请重试';
    errorMessage.value = message;
    applyResetPasswordError(message);
  } finally {
    pending.value = false;
  }
}

function startSmsCountdown(seconds: number) {
  if (smsCountdownTimer) {
    clearInterval(smsCountdownTimer);
    smsCountdownTimer = null;
  }

  smsCountdown.value = Math.max(0, Math.floor(seconds));
  if (smsCountdown.value <= 0) return;

  smsCountdownTimer = setInterval(() => {
    smsCountdown.value = Math.max(0, smsCountdown.value - 1);
    if (smsCountdown.value <= 0 && smsCountdownTimer) {
      clearInterval(smsCountdownTimer);
      smsCountdownTimer = null;
    }
  }, 1000);
}

async function handleSendSmsCode(target: 'code-login' | 'register' | 'reset-password') {
  if (smsCountdown.value > 0 || sendingCodeTarget.value) return;

  clearAllFieldErrors();

  const account =
    target === 'code-login'
      ? codeLoginForm.value.account.trim()
      : target === 'register'
        ? registerForm.value.account.trim()
        : resetPasswordForm.value.account.trim();
  const accountError = validateAccount(account);
  if (accountError) {
    if (target === 'code-login') fieldErrors.codeLogin.account = accountError;
    if (target === 'register') fieldErrors.register.account = accountError;
    if (target === 'reset-password') fieldErrors.resetVerify.account = accountError;
    return;
  }

  try {
    sendingCodeTarget.value = target;
    errorMessage.value = '';
    successMessage.value = '';
    const result = await sendPhoneCode({
      account,
      scene: target === 'register' ? 'register' : target === 'reset-password' ? 'reset-password' : 'login',
    });
    startSmsCountdown(result.retryAfterSeconds || 60);
    successMessage.value = isEmailAccount(account) ? '验证码已发送到邮箱，请注意查收' : '验证码已发送，请注意查收';
  } catch (error: any) {
    const message = error?.response?.data?.message || '验证码发送失败，请稍后再试';
    errorMessage.value = message;
    if (target === 'code-login') {
      applyCodeLoginError(message);
    } else if (target === 'register') {
      applyRegisterError(message);
    } else {
      applyResetVerifyError(message);
    }
  } finally {
    sendingCodeTarget.value = null;
  }
}

function smsButtonText(target: 'code-login' | 'register' | 'reset-password') {
  if (sendingCodeTarget.value === target) {
    return '发送中...';
  }
  if (smsCountdown.value > 0) {
    return `${smsCountdown.value}s后重发`;
  }
  return '发送验证码';
}

function cancelAgreementConfirm() {
  agreementConfirmVisible.value = false;
  agreementConfirmTarget.value = null;
}

async function confirmAgreementAndContinue() {
  const target = agreementConfirmTarget.value;
  if (!target) {
    return;
  }

  if (target === 'code-login') {
    agreedCodeLogin.value = true;
  } else if (target === 'password-login') {
    agreedPasswordLogin.value = true;
  } else {
    agreedRegister.value = true;
  }

  agreementConfirmVisible.value = false;
  agreementConfirmTarget.value = null;

  if (target === 'code-login') {
    await doSubmitCodeLogin();
  } else if (target === 'password-login') {
    await doSubmitPasswordLogin();
  } else {
    await doSubmitRegister();
  }
}

onBeforeUnmount(() => {
  if (smsCountdownTimer) {
    clearInterval(smsCountdownTimer);
    smsCountdownTimer = null;
  }
});
</script>

<template>
  <div class="auth-page h-screen overflow-hidden bg-[#ffffff]">
    <div
      v-if="agreementConfirmVisible"
      class="fixed inset-0 z-[120] flex items-center justify-center bg-[#000000]/30 px-4"
      @click.self="cancelAgreementConfirm"
    >
      <div class="w-full max-w-sm rounded-xl bg-[#ffffff] p-5 shadow-xl">
        <h3 class="text-base font-bold text-[#000000f2]">确认同意条款</h3>
        <p class="mt-2 text-sm leading-6 text-[#615d59]/80">继续前需要同意服务条款与隐私政策，是否确认并勾选？</p>
        <div class="mt-4 flex justify-end gap-2">
          <button
            type="button"
            class="h-9 rounded-lg px-4 text-sm font-semibold text-[#615d59] transition hover:bg-[#f6f5f4]"
            @click="cancelAgreementConfirm"
          >
            取消
          </button>
          <button
            type="button"
            class="h-9 rounded-lg bg-[#0075de] px-4 text-sm font-semibold text-[#ffffff] transition hover:opacity-95"
            @click="confirmAgreementAndContinue"
          >
            确认
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="forgotPasswordVisible"
      class="fixed inset-0 z-[121] flex items-center justify-center bg-[#000000]/35 px-4"
      @click.self="closeForgotPasswordModal"
    >
      <div class="w-full max-w-md rounded-2xl bg-[#ffffff] p-5 shadow-xl sm:p-6">
        <div class="mb-4">
          <h3 class="text-lg font-bold text-[#000000f2]">{{ forgotModalTitle }}</h3>
          <p class="mt-1 text-xs leading-6 text-[#615d59]/75">
            {{
              passwordSubMode === 'verify-code'
                ? '请先验证手机号/邮箱与验证码，验证通过后再设置新密码。'
                : '请设置新密码并确认，提交后可返回密码登录。'
            }}
          </p>
        </div>

        <form
          v-if="passwordSubMode === 'verify-code'"
          class="flex flex-col gap-2"
          @submit.prevent="submitResetCodeVerify"
        >
          <label class="flex flex-col gap-2">
            <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">账号</span>
            <input
              v-model="resetPasswordForm.account"
              type="text"
              class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
              placeholder="请输入手机号或邮箱"
            />
            <span class="field-error-slot ml-1">{{ fieldErrors.resetVerify.account || ' ' }}</span>
          </label>
          <label class="flex flex-col gap-2">
            <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">验证码</span>
            <div class="flex items-center gap-2">
              <input
                v-model="resetPasswordForm.code"
                type="text"
                class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
                placeholder="请输入验证码"
              />
              <button
                type="button"
                class="send-code-btn h-10 shrink-0 rounded-md px-3 text-[11px] font-bold tracking-[0.08em] transition"
                :class="
                  smsCountdown > 0 || sendingCodeTarget
                    ? 'cursor-not-allowed border-[#d8d5d2] bg-[#f0efee] text-[#a39e98]'
                    : 'cursor-pointer border-[#d8d5d2] bg-white text-[#0075de] hover:bg-[#ffffff] active:translate-y-[1px]'
                "
                :disabled="smsCountdown > 0 || !!sendingCodeTarget"
                @click="handleSendSmsCode('reset-password')"
              >
                {{ smsButtonText('reset-password') }}
              </button>
            </div>
            <span class="field-error-slot ml-1">{{ fieldErrors.resetVerify.code || ' ' }}</span>
          </label>
          <div class="mt-1 flex items-center justify-between">
            <button
              type="button"
              class="h-10 rounded-lg px-3 text-xs font-semibold text-[#615d59] transition hover:bg-[#f6f5f4]"
              @click="closeForgotPasswordModal"
            >
              取消
            </button>
            <button
              type="submit"
              class="h-10 rounded-lg bg-gradient-to-r from-[#0075de] to-[#005bab] px-5 text-sm font-bold text-[#ffffff] transition"
              :class="pending ? 'cursor-not-allowed opacity-70' : 'hover:opacity-95'"
            >
              <span v-if="pending" class="loading loading-spinner loading-xs mr-2"></span>
              验证验证码
            </button>
          </div>
        </form>

        <form v-else class="flex flex-col gap-2" @submit.prevent="submitResetPassword">
          <label class="flex flex-col gap-2">
            <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">账号</span>
            <input
              v-model="resetPasswordForm.account"
              type="text"
              disabled
              class="h-12 w-full cursor-not-allowed rounded-lg border-0 bg-[#f0efee] px-4 text-[#615d59]"
            />
          </label>
          <label class="flex flex-col gap-2">
            <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">新密码</span>
            <input
              v-model="resetPasswordForm.password"
              type="password"
              class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
              placeholder="请输入新密码"
            />
            <span class="field-error-slot ml-1">{{ fieldErrors.resetPassword.password || ' ' }}</span>
          </label>
          <label class="flex flex-col gap-2">
            <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">确认新密码</span>
            <input
              v-model="resetPasswordForm.confirmPassword"
              type="password"
              class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
              placeholder="请再次输入新密码"
            />
            <span class="field-error-slot ml-1">{{ fieldErrors.resetPassword.confirmPassword || ' ' }}</span>
          </label>
          <div class="mt-1 flex items-center justify-between">
            <button
              type="button"
              class="h-10 rounded-lg px-3 text-xs font-semibold text-[#615d59] transition hover:bg-[#f6f5f4]"
              @click="passwordSubMode = 'verify-code'"
            >
              返回上一步
            </button>
            <button
              type="submit"
              class="h-10 rounded-lg bg-gradient-to-r from-[#0075de] to-[#005bab] px-5 text-sm font-bold text-[#ffffff] transition"
              :class="pending ? 'cursor-not-allowed opacity-70' : 'hover:opacity-95'"
            >
              <span v-if="pending" class="loading loading-spinner loading-xs mr-2"></span>
              确认重置
            </button>
          </div>
        </form>
      </div>
    </div>

    <main class="flex h-full w-full">
      <section class="auth-hero hidden lg:flex">
        <div class="auth-hero__overlay"></div>
        <img
          class="auth-hero__image"
          src="/images/auth-hero-yy.jpg"
          alt="Fluency Visual"
        />
        <div class="auth-hero__content">
          <h1 class="text-4xl font-extrabold tracking-tight text-[#ffffff]">Fluency</h1>
          <div class="max-w-md">
            <h2 class="text-6xl font-extrabold leading-[1.1] tracking-tight text-[#ffffff]">
              Your story deserves to be heard.
            </h2>
            <div class="mt-8 h-1 w-24 rounded-full bg-[#ffffff]/30"></div>
          </div>
          <div class="flex items-center gap-4 text-sm font-semibold uppercase tracking-[0.2em] text-[#ffffff]/80">
            <span>Editorial Learning</span>
            <span class="h-2 w-2 rounded-full bg-[#ffffff]"></span>
            <span>Global Narrative</span>
          </div>
        </div>
      </section>

      <section class="auth-panel w-full bg-white px-6 py-6 md:px-10 lg:px-20 lg:py-8">
        <div class="mx-auto flex h-full w-full max-w-[440px] flex-col justify-center gap-5">
          <div class="lg:hidden">
            <h1 class="text-3xl font-black tracking-tight text-[#0075de]">Fluency</h1>
          </div>

          <div class="auth-tab-group grid h-12 grid-cols-3 rounded-xl bg-[#f6f5f4] p-1">
            <button
              type="button"
              class="auth-tab-btn inline-flex h-full items-center justify-center rounded-lg px-2 text-sm font-semibold tracking-[0.04em] transition duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005bab]/60 focus-visible:ring-offset-1 focus-visible:ring-offset-[#ffffff] active:scale-[0.99]"
              :class="
                mode === 'code-login'
                  ? 'bg-[#005bab] text-[#ffffff]'
                  : 'text-[#615d59]/80 hover:bg-[#ecebea] hover:text-[#31302e]'
              "
              @click="switchMode('code-login')"
            >
              验证码登录
            </button>
            <button
              type="button"
              class="auth-tab-btn inline-flex h-full items-center justify-center rounded-lg px-2 text-sm font-semibold tracking-[0.04em] transition duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005bab]/60 focus-visible:ring-offset-1 focus-visible:ring-offset-[#ffffff] active:scale-[0.99]"
              :class="
                mode === 'password-login'
                  ? 'bg-[#005bab] text-[#ffffff]'
                  : 'text-[#615d59]/80 hover:bg-[#ecebea] hover:text-[#31302e]'
              "
              @click="switchMode('password-login')"
            >
              密码登录
            </button>
            <button
              type="button"
              class="auth-tab-btn inline-flex h-full items-center justify-center rounded-lg px-2 text-sm font-semibold tracking-[0.04em] transition duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005bab]/60 focus-visible:ring-offset-1 focus-visible:ring-offset-[#ffffff] active:scale-[0.99]"
              :class="
                mode === 'register'
                  ? 'bg-[#005bab] text-[#ffffff]'
                  : 'text-[#615d59]/80 hover:bg-[#ecebea] hover:text-[#31302e]'
              "
              @click="switchMode('register')"
            >
              注册账号
            </button>
          </div>

          <div>
            <h2 class="text-3xl font-extrabold tracking-tight text-[#000000f2]">
              {{ panelTitle }}
            </h2>
          </div>

          <div v-if="successMessage" class="rounded-lg bg-[#1e9e5a]/10 px-4 py-3 text-sm text-[#1b7d48]">
            <div class="flex items-center gap-2">
              <Icon icon="solar:check-circle-bold" class="text-lg" />
              <span>{{ successMessage }}</span>
            </div>
          </div>

          <form v-if="mode === 'code-login'" class="flex flex-col gap-2" @submit.prevent="submitCodeLogin">
                <label class="flex flex-col gap-2">
                  <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">账号</span>
                  <input
                    v-model="codeLoginForm.account"
                    type="text"
                    class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
                    placeholder="请输入手机号或邮箱"
                  />
                  <span class="field-error-slot ml-1">{{ fieldErrors.codeLogin.account || ' ' }}</span>
                </label>
                <label class="flex flex-col gap-2">
                  <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">验证码</span>
                  <div class="flex items-center gap-2">
                    <input
                      v-model="codeLoginForm.code"
                      type="text"
                      class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
                      placeholder="请输入验证码"
                    />
                    <button
                      type="button"
                      class="send-code-btn h-10 shrink-0 rounded-md px-3 text-[11px] font-bold tracking-[0.08em] transition"
                      :class="
                        smsCountdown > 0 || sendingCodeTarget
                          ? 'cursor-not-allowed border-[#d8d5d2] bg-[#f0efee] text-[#a39e98]'
                          : 'cursor-pointer border-[#d8d5d2] bg-white text-[#0075de] hover:bg-[#ffffff] active:translate-y-[1px]'
                      "
                      :disabled="smsCountdown > 0 || !!sendingCodeTarget"
                      @click="handleSendSmsCode('code-login')"
                    >
                      {{ smsButtonText('code-login') }}
                    </button>
                  </div>
                  <span class="field-error-slot ml-1">{{ fieldErrors.codeLogin.code || ' ' }}</span>
                </label>
                <label class="flex items-start gap-2 text-xs leading-6 text-[#615d59]/70">
                  <input
                    v-model="agreedCodeLogin"
                    type="checkbox"
                    class="checkbox checkbox-xs mt-1 border-[#d8d5d2] bg-[#f6f5f4]"
                  />
                  <span>
                    已阅读并同意
                    <a href="#" class="underline hover:text-[#0075de]">服务条款</a>
                    与
                    <a href="#" class="underline hover:text-[#0075de]">隐私政策</a>
                  </span>
                </label>
                <button
                  type="submit"
                  class="h-12 w-full rounded-lg bg-gradient-to-r from-[#0075de] to-[#005bab] text-sm font-extrabold uppercase tracking-[0.16em] text-[#ffffff] transition active:scale-[0.99]"
                  :class="pending ? 'cursor-not-allowed opacity-70' : 'hover:opacity-95'"
                >
                  <span v-if="pending" class="loading loading-spinner loading-sm mr-2"></span>
                  登录
                </button>
          </form>

          <form v-else-if="mode === 'password-login'" class="flex flex-col gap-2" @submit.prevent="submitPasswordLogin">
            <label class="flex flex-col gap-2">
              <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">账号</span>
              <input
                v-model="passwordLoginForm.account"
                type="text"
                class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
                placeholder="请输入手机号或邮箱"
              />
              <span class="field-error-slot ml-1">{{ fieldErrors.passwordLogin.account || ' ' }}</span>
            </label>
            <label class="flex flex-col gap-2">
              <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">密码</span>
              <input
                v-model="passwordLoginForm.password"
                type="password"
                class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
                placeholder="请输入密码"
              />
              <span class="field-error-slot ml-1">{{ fieldErrors.passwordLogin.password || ' ' }}</span>
            </label>
            <div class="-mt-1 flex items-center justify-end">
              <button
                type="button"
                class="cursor-pointer text-xs font-semibold text-[#0075de]/85 transition hover:text-[#0075de] hover:underline"
                @click="openForgotPassword"
              >
                忘记密码？
              </button>
            </div>
            <label class="flex items-start gap-2 text-xs leading-6 text-[#615d59]/70">
              <input
                v-model="agreedPasswordLogin"
                type="checkbox"
                class="checkbox checkbox-xs mt-1 border-[#d8d5d2] bg-[#f6f5f4]"
              />
              <span>
                已阅读并同意
                <a href="#" class="underline hover:text-[#0075de]">服务条款</a>
                与
                <a href="#" class="underline hover:text-[#0075de]">隐私政策</a>
              </span>
            </label>
            <button
              type="submit"
              class="h-12 w-full rounded-lg bg-gradient-to-r from-[#0075de] to-[#005bab] text-sm font-extrabold uppercase tracking-[0.16em] text-[#ffffff] transition active:scale-[0.99]"
              :class="pending ? 'cursor-not-allowed opacity-70' : 'hover:opacity-95'"
            >
              <span v-if="pending" class="loading loading-spinner loading-sm mr-2"></span>
              登录
            </button>
          </form>

          <form v-else class="flex flex-col gap-2" @submit.prevent="submitRegister">
                <label class="flex flex-col gap-2">
                  <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">账号</span>
                  <input
                    v-model="registerForm.account"
                    type="text"
                    class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
                    placeholder="请输入手机号或邮箱"
                  />
                  <span class="field-error-slot ml-1">{{ fieldErrors.register.account || ' ' }}</span>
                </label>
                <label class="flex flex-col gap-2">
                  <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">验证码</span>
                  <div class="flex items-center gap-2">
                    <input
                      v-model="registerForm.code"
                      type="text"
                      class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
                      placeholder="请输入验证码"
                    />
                    <button
                      type="button"
                      class="send-code-btn h-10 shrink-0 rounded-md px-3 text-[11px] font-bold tracking-[0.08em] transition"
                      :class="
                        smsCountdown > 0 || sendingCodeTarget
                          ? 'cursor-not-allowed border-[#d8d5d2] bg-[#f0efee] text-[#a39e98]'
                          : 'cursor-pointer border-[#d8d5d2] bg-white text-[#0075de] hover:bg-[#ffffff] active:translate-y-[1px]'
                      "
                      :disabled="smsCountdown > 0 || !!sendingCodeTarget"
                      @click="handleSendSmsCode('register')"
                    >
                      {{ smsButtonText('register') }}
                    </button>
                  </div>
                  <span class="field-error-slot ml-1">{{ fieldErrors.register.code || ' ' }}</span>
                </label>
                <label class="flex flex-col gap-2">
                  <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">密码</span>
                  <input
                    v-model="registerForm.password"
                    type="password"
                    class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
                    placeholder="请输入密码"
                  />
                  <span class="field-error-slot ml-1">{{ fieldErrors.register.password || ' ' }}</span>
                </label>
                <label class="flex flex-col gap-2">
                  <span class="ml-1 text-sm font-semibold tracking-[0.06em] text-[#615d59]">确认密码</span>
                  <input
                    v-model="registerForm.confirmPassword"
                    type="password"
                    class="h-12 w-full rounded-lg border-0 bg-[#f6f5f4] px-4 text-[#000000f2] placeholder:text-[#615d59]/45 focus:outline-none focus:ring-2 focus:ring-[#005bab]"
                    placeholder="请再次输入密码"
                  />
                  <span class="field-error-slot ml-1">{{ fieldErrors.register.confirmPassword || ' ' }}</span>
                </label>
                <label class="flex items-start gap-2 text-xs leading-6 text-[#615d59]/70">
                  <input
                    v-model="agreedRegister"
                    type="checkbox"
                    class="checkbox checkbox-xs mt-1 border-[#d8d5d2] bg-[#f6f5f4]"
                  />
                  <span>
                    已阅读并同意
                    <a href="#" class="underline hover:text-[#0075de]">服务条款</a>
                    与
                    <a href="#" class="underline hover:text-[#0075de]">隐私政策</a>
                  </span>
                </label>
                <button
                  type="submit"
                  class="h-12 w-full rounded-lg bg-gradient-to-r from-[#0075de] to-[#005bab] text-sm font-extrabold uppercase tracking-[0.16em] text-[#ffffff] transition active:scale-[0.99]"
                  :class="pending ? 'cursor-not-allowed opacity-70' : 'hover:opacity-95'"
                >
                  <span v-if="pending" class="loading loading-spinner loading-sm mr-2"></span>
                  注册账号
                </button>
          </form>

          <div class="flex items-center gap-4 py-1">
            <div class="h-px w-full bg-[#d8d5d2]/35"></div>
            <span class="whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.2em] text-[#615d59]/45">Social Connect</span>
            <div class="h-px w-full bg-[#d8d5d2]/35"></div>
          </div>

          <button
            type="button"
            class="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[#d8d5d2]/45 text-xs font-bold uppercase tracking-[0.12em] text-[#000000f2] transition hover:bg-[#f6f5f4]"
          >
            <Icon icon="solar:qr-code-linear" class="text-base" />
            微信扫码（即将开放）
          </button>

        </div>
      </section>
  </main>
</div>
</template>

<style scoped>
.auth-hero {
  position: relative;
  overflow: hidden;
  background: #005bab;
}

@media (min-width: 1024px) {
  .auth-hero {
    width: calc(50% - 175px);
  }

  .auth-panel {
    width: calc(50% + 175px);
  }
}

.auth-hero__image {
  position: absolute;
  inset: 0;
  height: 100%;
  width: 100%;
  object-fit: cover;
}

.auth-hero__overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.34);
  z-index: 1;
}

.auth-hero__content {
  position: relative;
  z-index: 2;
  display: flex;
  height: 100%;
  width: 100%;
  flex-direction: column;
  justify-content: space-between;
  padding: 4rem;
}

.field-error-slot {
  min-height: 18px;
  font-size: 12px;
  line-height: 18px;
  color: #c2284f;
}

.send-code-btn {
  border-width: 1px;
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.06);
}

.auth-panel input[type='text'],
.auth-panel input[type='password'] {
  height: 2.5rem;
}

.auth-panel input::placeholder {
  font-size: 12px;
}

:global(:root[data-theme='dark']) .auth-page {
  background: var(--color-base-200) !important;
}

:global(:root[data-theme='dark']) .auth-panel {
  background: var(--color-base-100) !important;
  color: var(--color-base-content);
}

:global(:root[data-theme='dark']) .auth-tab-group {
  background: color-mix(in srgb, var(--color-base-200) 90%, #000000 10%) !important;
}

:global(:root[data-theme='dark']) .auth-tab-btn {
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent) !important;
}

:global(:root[data-theme='dark']) .auth-tab-btn[class*='bg-[#005bab'] {
  background: var(--color-primary) !important;
  color: #102033 !important;
}

:global(:root[data-theme='dark']) .auth-panel input[type='text'],
:global(:root[data-theme='dark']) .auth-panel input[type='password'] {
  background: color-mix(in srgb, var(--color-base-200) 86%, #000000 14%) !important;
  color: var(--color-base-content) !important;
}

:global(:root[data-theme='dark']) .auth-panel input::placeholder {
  color: color-mix(in srgb, var(--color-base-content) 46%, transparent) !important;
}

:global(:root[data-theme='dark']) .auth-panel .checkbox {
  border-color: color-mix(in srgb, var(--color-base-content) 26%, transparent) !important;
  background: color-mix(in srgb, var(--color-base-200) 90%, #000000 10%) !important;
}

:global(:root[data-theme='dark']) .send-code-btn {
  border-color: color-mix(in srgb, var(--color-base-content) 24%, transparent) !important;
  background: color-mix(in srgb, var(--color-base-100) 84%, #000000 16%) !important;
  color: var(--color-primary) !important;
  box-shadow: none;
}

:global(:root[data-theme='dark']) .send-code-btn[disabled] {
  background: color-mix(in srgb, var(--color-base-200) 92%, #000000 8%) !important;
  color: color-mix(in srgb, var(--color-base-content) 40%, transparent) !important;
}

:global(:root[data-theme='dark']) .field-error-slot {
  color: #ff9ab3;
}

</style>
