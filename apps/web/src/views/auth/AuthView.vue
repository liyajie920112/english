<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BrandPanel from './components/BrandPanel.vue';
import FeatureList from './components/FeatureList.vue';
import LoginCard from './components/LoginCard.vue';
import LoginTabs, { type LoginTabMode } from './components/LoginTabs.vue';
import { getLegalCurrent, sendPhoneCode } from '../../api/auth';
import { useCapCaptcha } from '../../composables/useCapCaptcha';
import { useAuth } from '../../composables/useAuth';

type AuthMode = LoginTabMode | 'register';
type AgreementTarget = 'code-login' | 'password-login' | 'register';

const router = useRouter();
const route = useRoute();
const {
  loginWithCode,
  loginWithPassword,
  registerWithPassword,
  verifyResetCodeForAccount,
  resetPasswordForAccount,
} = useAuth();
const { solveCapToken, resetCapCaptcha } = useCapCaptcha();

const mode = ref<AuthMode>('password-login');
const passwordSubMode = ref<'login' | 'verify-code' | 'reset-password'>('login');
const forgotPasswordVisible = ref(false);
const pending = ref(false);
const sendingCodeTarget = ref<'code-login' | 'register' | 'reset-password' | null>(null);
const captchaVerifyingTarget = ref<'code-login' | 'register' | 'reset-password' | null>(null);
const smsCountdown = ref(0);
const errorMessage = ref('');
const successMessage = ref('');
const agreementConfirmVisible = ref(false);
const agreementConfirmTarget = ref<AgreementTarget | null>(null);
const agreedCodeLogin = ref(false);
const agreedPasswordLogin = ref(false);
const agreedRegister = ref(false);
const showPasswordLogin = ref(false);
const showRegisterPassword = ref(false);
const showRegisterConfirmPassword = ref(false);
const showResetPassword = ref(false);
const showResetConfirmPassword = ref(false);
const legalVersionsByType = ref<Record<string, string>>({});

const codeLoginForm = ref({
  account: '',
  code: '',
});

const passwordLoginForm = ref({
  account: '',
  password: '',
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
  return typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/home';
});

const loginTabMode = computed<LoginTabMode>(() => (mode.value === 'register' ? 'password-login' : mode.value));

const cardTitle = computed(() => (mode.value === 'register' ? '创建小鸟英语账号' : '欢迎登录小鸟英语'));

const needReconsent = computed(() => route.query.reconsent === '1');
const cardSubtitle = computed(() => {
  if (needReconsent.value) return '协议已更新，请先勾选同意后继续使用';
  return mode.value === 'register' ? '填写信息，开启你的学习旅程' : '选择适合你的方式登录';
});

const forgotModalTitle = computed(() =>
  passwordSubMode.value === 'verify-code' ? '找回密码 - 验证身份' : '找回密码 - 设置新密码',
);

function buildLegalConsentPayload() {
  return Object.keys(legalVersionsByType.value).length > 0 ? { versionsByType: legalVersionsByType.value } : undefined;
}

function openAgreementConfirm(target: AgreementTarget) {
  agreementConfirmTarget.value = target;
  agreementConfirmVisible.value = true;
}

function switchMode(nextMode: AuthMode) {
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

function validatePhoneOnly(account: string) {
  if (!account.trim()) return '请输入手机号';
  if (!isPhoneAccount(account.trim())) {
    return '注册仅支持中国大陆手机号（11位）';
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
    const legalConsent = buildLegalConsentPayload();
    await loginWithCode(codeLoginForm.value.account, codeLoginForm.value.code, legalConsent);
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
    const legalConsent = buildLegalConsentPayload();
    await loginWithPassword(
      passwordLoginForm.value.account,
      passwordLoginForm.value.password,
      legalConsent,
    );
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
  const accountError = validatePhoneOnly(registerForm.value.account);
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
    const legalConsent = buildLegalConsentPayload();
    await registerWithPassword({
      account: registerForm.value.account,
      code: registerForm.value.code,
      password: registerForm.value.password,
      confirmPassword: registerForm.value.confirmPassword,
      legalConsent,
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
  if (smsCountdown.value > 0 || sendingCodeTarget.value || captchaVerifyingTarget.value) return;

  clearAllFieldErrors();

  const account =
    target === 'code-login'
      ? codeLoginForm.value.account.trim()
      : target === 'register'
        ? registerForm.value.account.trim()
        : resetPasswordForm.value.account.trim();
  const accountError = validateAccount(account);
  const registerPhoneError = target === 'register' ? validatePhoneOnly(account) : '';
  const resolvedAccountError = target === 'register' ? registerPhoneError : accountError;
  if (resolvedAccountError) {
    if (target === 'code-login') fieldErrors.codeLogin.account = resolvedAccountError;
    if (target === 'register') fieldErrors.register.account = resolvedAccountError;
    if (target === 'reset-password') fieldErrors.resetVerify.account = resolvedAccountError;
    return;
  }

  const isPhone = isPhoneAccount(account);
  let captchaToken: string | undefined;

  try {
    if (isPhone) {
      captchaVerifyingTarget.value = target;
      captchaToken = await solveCapToken();
    }

    captchaVerifyingTarget.value = null;
    sendingCodeTarget.value = target;
    errorMessage.value = '';
    successMessage.value = '';
    const result = await sendPhoneCode({
      account,
      scene: target === 'register' ? 'register' : target === 'reset-password' ? 'reset-password' : 'login',
      ...(captchaToken ? { captchaToken } : {}),
    });
    startSmsCountdown(result.retryAfterSeconds || 60);
    successMessage.value = isEmailAccount(account) ? '验证码已发送到邮箱，请注意查收' : '验证码已发送，请注意查收';
  } catch (error: any) {
    const message = error?.response?.data?.message || error?.message || '验证码发送失败，请稍后再试';
    errorMessage.value = message;
    if (target === 'code-login') {
      applyCodeLoginError(message);
    } else if (target === 'register') {
      applyRegisterError(message);
    } else {
      applyResetVerifyError(message);
    }
  } finally {
    captchaVerifyingTarget.value = null;
    sendingCodeTarget.value = null;
    if (isPhone) {
      resetCapCaptcha();
    }
  }
}

function smsButtonText(target: 'code-login' | 'register' | 'reset-password') {
  if (captchaVerifyingTarget.value === target) return '验证中...';
  if (sendingCodeTarget.value === target) return '发送中...';
  if (smsCountdown.value > 0) return `${smsCountdown.value}s后重发`;
  return '获取验证码';
}

function cancelAgreementConfirm() {
  agreementConfirmVisible.value = false;
  agreementConfirmTarget.value = null;
}

async function confirmAgreementAndContinue() {
  const target = agreementConfirmTarget.value;
  if (!target) return;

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

getLegalCurrent()
  .then((docs) => {
    const versions: Record<string, string> = {};
    if (docs.terms?.version) versions.terms = docs.terms.version;
    if (docs.privacy?.version) versions.privacy = docs.privacy.version;
    legalVersionsByType.value = versions;
  })
  .catch(() => {
    legalVersionsByType.value = {};
  });
</script>

<template>
  <div class="auth-page">
    <div
      v-if="agreementConfirmVisible"
      class="fixed inset-0 z-[120] flex items-center justify-center bg-[#06233d]/34 px-4 backdrop-blur-[2px]"
      @click.self="cancelAgreementConfirm"
    >
      <div class="agreement-dialog">
        <h3>确认同意条款</h3>
        <p>继续登录或注册前，需要先确认已阅读并同意用户协议与隐私政策。</p>
        <div class="mt-6 flex justify-end gap-3">
          <button type="button" class="dialog-btn is-ghost" @click="cancelAgreementConfirm">取消</button>
          <button type="button" class="dialog-btn is-primary" @click="confirmAgreementAndContinue">确认并继续</button>
        </div>
      </div>
    </div>

    <div
      v-if="forgotPasswordVisible"
      class="fixed inset-0 z-[121] flex items-center justify-center bg-[#06233d]/38 px-4 backdrop-blur-[2px]"
      @click.self="closeForgotPasswordModal"
    >
      <div class="forgot-dialog">
        <div class="mb-6 flex items-start justify-between gap-4">
          <div>
            <h3>{{ forgotModalTitle }}</h3>
            <p>
              {{
                passwordSubMode === 'verify-code'
                  ? '先验证账号和验证码，通过后即可设置新密码。'
                  : '请设置新密码，提交后返回密码登录。'
              }}
            </p>
          </div>
          <button type="button" class="dialog-close" aria-label="关闭" @click="closeForgotPasswordModal">
            <Icon icon="solar:close-circle-linear" />
          </button>
        </div>

        <form v-if="passwordSubMode === 'verify-code'" class="auth-form" @submit.prevent="submitResetCodeVerify">
          <label class="form-field">
            <span>账号</span>
            <div class="input-wrap">
              <Icon icon="solar:user-linear" />
              <input v-model="resetPasswordForm.account" type="text" placeholder="请输入手机号或邮箱" />
            </div>
            <small>{{ fieldErrors.resetVerify.account || ' ' }}</small>
          </label>

          <label class="form-field">
            <span>验证码</span>
            <div class="code-row">
              <div class="input-wrap">
                <Icon icon="solar:shield-check-linear" />
                <input v-model="resetPasswordForm.code" type="text" placeholder="请输入验证码" />
              </div>
              <button
                type="button"
                class="code-btn"
                :disabled="smsCountdown > 0 || !!sendingCodeTarget || !!captchaVerifyingTarget"
                @click="handleSendSmsCode('reset-password')"
              >
                {{ smsButtonText('reset-password') }}
              </button>
            </div>
            <small>{{ fieldErrors.resetVerify.code || ' ' }}</small>
          </label>

          <button type="submit" class="submit-btn mt-2" :disabled="pending">
            <span v-if="pending" class="loading loading-spinner loading-sm"></span>
            验证验证码
          </button>
        </form>

        <form v-else class="auth-form" @submit.prevent="submitResetPassword">
          <label class="form-field">
            <span>账号</span>
            <div class="input-wrap is-disabled">
              <Icon icon="solar:user-linear" />
              <input v-model="resetPasswordForm.account" type="text" disabled />
            </div>
          </label>

          <label class="form-field">
            <span>新密码</span>
            <div class="input-wrap">
              <Icon icon="solar:lock-password-linear" />
              <input
                v-model="resetPasswordForm.password"
                :type="showResetPassword ? 'text' : 'password'"
                placeholder="请输入新密码"
              />
              <button type="button" class="input-icon-btn" @click="showResetPassword = !showResetPassword">
                <Icon :icon="showResetPassword ? 'solar:eye-linear' : 'solar:eye-closed-linear'" />
              </button>
            </div>
            <small>{{ fieldErrors.resetPassword.password || ' ' }}</small>
          </label>

          <label class="form-field">
            <span>确认新密码</span>
            <div class="input-wrap">
              <Icon icon="solar:lock-password-linear" />
              <input
                v-model="resetPasswordForm.confirmPassword"
                :type="showResetConfirmPassword ? 'text' : 'password'"
                placeholder="请再次输入新密码"
              />
              <button type="button" class="input-icon-btn" @click="showResetConfirmPassword = !showResetConfirmPassword">
                <Icon :icon="showResetConfirmPassword ? 'solar:eye-linear' : 'solar:eye-closed-linear'" />
              </button>
            </div>
            <small>{{ fieldErrors.resetPassword.confirmPassword || ' ' }}</small>
          </label>

          <div class="mt-2 grid grid-cols-[auto_1fr] items-center gap-3">
            <button type="button" class="back-link justify-self-start" @click="passwordSubMode = 'verify-code'">
              返回上一步
            </button>
            <button type="submit" class="submit-btn" :disabled="pending">
              <span v-if="pending" class="loading loading-spinner loading-sm"></span>
              确认重置
            </button>
          </div>
        </form>
      </div>
    </div>

    <main class="auth-main">
      <picture class="auth-bg-picture" aria-hidden="true">
        <source srcset="/images/auth-bg.avif" type="image/avif" />
        <img class="auth-bg-image" src="/images/auth-bg.webp" alt="" />
      </picture>

      <BrandPanel class="auth-brand" hide-illustration />

      <section class="auth-card-zone">
        <LoginCard>
          <div class="card-inner">
            <header class="login-head">
              <h2>{{ cardTitle }}</h2>
            </header>

            <LoginTabs
              v-if="mode !== 'register'"
              :model-value="loginTabMode"
              class="mt-8"
              @update:model-value="switchMode"
            />

            <div v-if="successMessage" class="notice is-success">
              <Icon icon="solar:check-circle-bold" />
              <span>{{ successMessage }}</span>
            </div>

            <div v-if="errorMessage" class="notice is-error">
              <Icon icon="solar:danger-circle-bold" />
              <span>{{ errorMessage }}</span>
            </div>

            <form v-if="mode === 'password-login'" class="auth-form mt-9" @submit.prevent="submitPasswordLogin">
              <label class="form-field">
                <div class="input-wrap">
                  <Icon icon="solar:user-linear" />
                  <input v-model="passwordLoginForm.account" type="text" placeholder="请输入账号/邮箱" />
                </div>
                <small>{{ fieldErrors.passwordLogin.account || ' ' }}</small>
              </label>

              <label class="form-field">
                <div class="input-wrap">
                  <Icon icon="solar:lock-password-linear" />
                  <input
                    v-model="passwordLoginForm.password"
                    :type="showPasswordLogin ? 'text' : 'password'"
                    placeholder="请输入密码"
                  />
                  <button type="button" class="input-icon-btn" @click="showPasswordLogin = !showPasswordLogin">
                    <Icon :icon="showPasswordLogin ? 'solar:eye-linear' : 'solar:eye-closed-linear'" />
                  </button>
                </div>
                <small>{{ fieldErrors.passwordLogin.password || ' ' }}</small>
              </label>

              <div class="form-row">
                <button type="button" class="forgot-link" @click="openForgotPassword">忘记密码?</button>
              </div>

              <label class="agreement-row">
                <input v-model="agreedPasswordLogin" type="checkbox" />
                <span>
                  已阅读并同意
                  <a href="/legal/terms" target="_blank" rel="noopener">用户协议</a>
                  与
                  <a href="/legal/privacy" target="_blank" rel="noopener">隐私政策</a>
                </span>
              </label>

              <button type="submit" class="submit-btn" :disabled="pending">
                <span v-if="pending" class="loading loading-spinner loading-sm"></span>
                登录
              </button>
            </form>

            <form v-else-if="mode === 'code-login'" class="auth-form mt-9" @submit.prevent="submitCodeLogin">
              <label class="form-field">
                <div class="input-wrap">
                  <Icon icon="solar:smartphone-2-linear" />
                  <input v-model="codeLoginForm.account" type="text" placeholder="请输入手机号或邮箱" />
                </div>
                <small>{{ fieldErrors.codeLogin.account || ' ' }}</small>
              </label>

              <label class="form-field">
                <div class="code-row">
                  <div class="input-wrap">
                    <Icon icon="solar:shield-check-linear" />
                    <input v-model="codeLoginForm.code" type="text" placeholder="请输入验证码" />
                  </div>
                  <button
                    type="button"
                    class="code-btn"
                    :disabled="smsCountdown > 0 || !!sendingCodeTarget || !!captchaVerifyingTarget"
                    @click="handleSendSmsCode('code-login')"
                  >
                    {{ smsButtonText('code-login') }}
                  </button>
                </div>
                <small>{{ fieldErrors.codeLogin.code || ' ' }}</small>
              </label>

              <label class="agreement-row">
                <input v-model="agreedCodeLogin" type="checkbox" />
                <span>
                  已阅读并同意
                  <a href="/legal/terms" target="_blank" rel="noopener">用户协议</a>
                  与
                  <a href="/legal/privacy" target="_blank" rel="noopener">隐私政策</a>
                </span>
              </label>

              <button type="submit" class="submit-btn" :disabled="pending">
                <span v-if="pending" class="loading loading-spinner loading-sm"></span>
                登录
              </button>
            </form>

            <section v-else-if="mode === 'wechat-login'" class="wechat-panel">
              <div class="qr-box">
                <Icon icon="solar:qr-code-linear" />
              </div>
              <p>请使用微信扫码登录</p>
              <button type="button" class="back-link" @click="switchMode('password-login')">返回账号登录</button>
            </section>

            <form v-else class="auth-form mt-8" @submit.prevent="submitRegister">
              <label class="form-field">
                <div class="input-wrap">
                  <Icon icon="solar:user-plus-linear" />
                  <input v-model="registerForm.account" type="text" placeholder="请输入手机号" />
                </div>
                <small>{{ fieldErrors.register.account || ' ' }}</small>
              </label>

              <label class="form-field">
                <div class="code-row">
                  <div class="input-wrap">
                    <Icon icon="solar:shield-check-linear" />
                    <input v-model="registerForm.code" type="text" placeholder="请输入验证码" />
                  </div>
                  <button
                    type="button"
                    class="code-btn"
                    :disabled="smsCountdown > 0 || !!sendingCodeTarget || !!captchaVerifyingTarget"
                    @click="handleSendSmsCode('register')"
                  >
                    {{ smsButtonText('register') }}
                  </button>
                </div>
                <small>{{ fieldErrors.register.code || ' ' }}</small>
              </label>

              <label class="form-field">
                <div class="input-wrap">
                  <Icon icon="solar:lock-password-linear" />
                  <input
                    v-model="registerForm.password"
                    :type="showRegisterPassword ? 'text' : 'password'"
                    placeholder="请输入密码"
                  />
                  <button type="button" class="input-icon-btn" @click="showRegisterPassword = !showRegisterPassword">
                    <Icon :icon="showRegisterPassword ? 'solar:eye-linear' : 'solar:eye-closed-linear'" />
                  </button>
                </div>
                <small>{{ fieldErrors.register.password || ' ' }}</small>
              </label>

              <label class="form-field">
                <div class="input-wrap">
                  <Icon icon="solar:lock-password-linear" />
                  <input
                    v-model="registerForm.confirmPassword"
                    :type="showRegisterConfirmPassword ? 'text' : 'password'"
                    placeholder="请再次输入密码"
                  />
                  <button
                    type="button"
                    class="input-icon-btn"
                    @click="showRegisterConfirmPassword = !showRegisterConfirmPassword"
                  >
                    <Icon :icon="showRegisterConfirmPassword ? 'solar:eye-linear' : 'solar:eye-closed-linear'" />
                  </button>
                </div>
                <small>{{ fieldErrors.register.confirmPassword || ' ' }}</small>
              </label>

              <label class="agreement-row">
                <input v-model="agreedRegister" type="checkbox" />
                <span>
                  已阅读并同意
                  <a href="/legal/terms" target="_blank" rel="noopener">用户协议</a>
                  与
                  <a href="/legal/privacy" target="_blank" rel="noopener">隐私政策</a>
                </span>
              </label>

              <button type="submit" class="submit-btn" :disabled="pending">
                <span v-if="pending" class="loading loading-spinner loading-sm"></span>
                立即注册
              </button>
            </form>

            <!-- <template v-if="mode === 'password-login' || mode === 'code-login'">
              <div class="other-divider">
                <span></span>
                <p>或使用其他方式登录</p>
                <span></span>
              </div>

              <button type="button" class="wechat-btn" @click="switchMode('wechat-login')">
                <Icon icon="mdi:wechat" />
                微信扫码登录
              </button>
            </template> -->

            <footer class="login-footer">
              <template v-if="mode === 'register'">
                已有账号？
                <button type="button" @click="switchMode('password-login')">返回登录</button>
              </template>
              <template v-else>
                还没有账号？
                <button type="button" @click="switchMode('register')">立即注册</button>
              </template>
            </footer>
          </div>
        </LoginCard>
      </section>

    </main>

    <FeatureList class="auth-features" />
  </div>
</template>

<style scoped>
.auth-page {
  position: relative;
  display: flex;
  height: 100vh;
  flex-direction: column;
  overflow: hidden;
  background:
    radial-gradient(circle at 23% 48%, rgba(255, 255, 255, 0.78) 0 8%, transparent 24%),
    linear-gradient(180deg, #d8edff 0%, #eaf6ff 50%, #f8fcff 100%);
  color: #0a3158;
  font-family: var(--app-font-sans, var(--font-sans));
}

.auth-bg-picture,
.auth-bg-image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.auth-bg-picture {
  z-index: 0;
  pointer-events: none;
}

.auth-bg-image {
  object-fit: cover;
}

.auth-main {
  position: relative;
  z-index: 1;
  display: grid;
  flex: 1 1 auto;
  min-height: 0;
  grid-template-columns: 52% 48%;
  overflow: hidden;
}

.auth-brand {
  min-width: 0;
}

.auth-card-zone {
  z-index: 2;
  display: flex;
  height: 100%;
  min-width: 0;
  min-height: 0;
  align-items: center;
  justify-content: center;
  padding: 34px 70px 34px 34px;
}

.card-inner {
  display: flex;
  flex: 1 1 auto;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 70px 100px 46px;
  scrollbar-width: thin;
  scrollbar-color: rgba(0, 91, 171, 0.22) transparent;
}

.card-inner::-webkit-scrollbar {
  width: 6px;
}

.card-inner::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(0, 91, 171, 0.2);
}

.login-head {
  text-align: center;
}

.login-head h2 {
  margin: 0;
  color: #062b50;
  font-size: 40px;
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: -0.055em;
}

.login-head p {
  margin: 28px 0 0;
  color: #8b98a6;
  font-size: 19px;
  font-weight: 500;
}

.auth-form {
  display: flex;
  flex-direction: column;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-field > span {
  color: #52677b;
  font-size: 14px;
  font-weight: 700;
}

.input-wrap {
  display: grid;
  height: 56px;
  grid-template-columns: 22px 1fr auto;
  align-items: center;
  gap: 12px;
  border: 1px solid #dbe3ef;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.82);
  padding: 0 18px;
  color: #a1adba;
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease,
    background-color 160ms ease;
}

.input-wrap:focus-within {
  border-color: #005bab;
  background: #ffffff;
  box-shadow: 0 0 0 4px rgba(0, 91, 171, 0.08);
}

.input-wrap.is-disabled {
  background: #f2f6fb;
}

.input-wrap svg {
  width: 20px;
  height: 20px;
}

.input-wrap input {
  min-width: 0;
  border: 0;
  background: transparent;
  color: #0a3158;
  font-size: 16px;
  font-weight: 500;
  outline: none;
}

.input-wrap input::placeholder {
  color: #9aa8b8;
}

.input-icon-btn {
  display: inline-flex;
  width: 28px;
  height: 28px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #99a8b8;
  transition:
    background-color 160ms ease,
    color 160ms ease;
}

.input-icon-btn:hover {
  background: #edf5ff;
  color: #005bab;
}

.form-field small {
  min-height: 18px;
  padding-left: 4px;
  color: #ce3152;
  font-size: 12px;
  line-height: 18px;
}

.code-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 136px;
  gap: 12px;
}

.code-btn {
  height: 56px;
  cursor: pointer;
  border: 1px solid #005bab;
  border-radius: 12px;
  background: #ffffff;
  color: #005bab;
  font-size: 14px;
  font-weight: 800;
  transition:
    background-color 160ms ease,
    color 160ms ease,
    opacity 160ms ease;
}

.code-btn:hover:not(:disabled) {
  background: #edf6ff;
}

.code-btn:disabled {
  cursor: not-allowed;
  border-color: #dbe3ef;
  color: #94a3b3;
  opacity: 0.78;
}

.form-row {
  margin: -2px 0 18px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  color: #607184;
  font-size: 14px;
  font-weight: 600;
}

.remember-row,
.agreement-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #607184;
  font-size: 14px;
  font-weight: 600;
}

.remember-row input,
.agreement-row input {
  width: 16px;
  height: 16px;
  accent-color: #005bab;
}

.agreement-row {
  margin-bottom: 18px;
  align-items: center;
  font-size: 13px;
  line-height: 1.45;
}

.agreement-row a {
  color: #005bab;
  font-weight: 800;
  text-decoration: none;
}

.forgot-link,
.back-link,
.login-footer button {
  cursor: pointer;
  border: 0;
  background: transparent;
  color: #005bab;
  font-weight: 800;
}

.forgot-link:hover,
.back-link:hover,
.login-footer button:hover {
  text-decoration: underline;
}

.submit-btn {
  display: inline-flex;
  width: 100%;
  height: 60px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 0;
  border-radius: 12px;
  background: #005bab;
  color: #ffffff;
  font-size: 17px;
  font-weight: 800;
  box-shadow: 0 18px 32px rgba(0, 91, 171, 0.2);
  transition:
    background-color 160ms ease,
    box-shadow 160ms ease,
    transform 160ms ease,
    opacity 160ms ease;
}

.submit-btn:hover:not(:disabled) {
  background: #004e94;
  box-shadow: 0 20px 40px rgba(0, 91, 171, 0.24);
}

.submit-btn:active:not(:disabled) {
  transform: translateY(1px);
}

.submit-btn:disabled {
  cursor: not-allowed;
  opacity: 0.68;
}

.notice {
  margin-top: 18px;
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: 12px;
  padding: 12px 14px;
  font-size: 13px;
  font-weight: 700;
}

.notice svg {
  width: 18px;
  height: 18px;
}

.notice.is-success {
  background: rgba(18, 170, 106, 0.1);
  color: #118151;
}

.notice.is-error {
  background: rgba(206, 49, 82, 0.1);
  color: #b42b48;
}

.wechat-panel {
  margin-top: 52px;
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.qr-box {
  display: flex;
  width: 190px;
  height: 190px;
  align-items: center;
  justify-content: center;
  border: 1px dashed #b9c8d9;
  border-radius: 24px;
  background:
    linear-gradient(45deg, rgba(0, 91, 171, 0.04) 25%, transparent 25%) 0 0 / 24px 24px,
    linear-gradient(45deg, transparent 75%, rgba(0, 91, 171, 0.04) 75%) 0 0 / 24px 24px,
    #ffffff;
  color: #005bab;
}

.qr-box svg {
  width: 88px;
  height: 88px;
}

.wechat-panel p {
  margin: 24px 0 18px;
  color: #607184;
  font-size: 16px;
  font-weight: 700;
}

.other-divider {
  margin: 30px 0 24px;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 28px;
}

.other-divider span {
  height: 1px;
  background: #dbe3ef;
}

.other-divider p {
  margin: 0;
  color: #9aa8b8;
  font-size: 14px;
  font-weight: 600;
}

.wechat-btn {
  display: inline-flex;
  height: 56px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 12px;
  border: 1px solid #dbe3ef;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.72);
  color: #0a3158;
  font-size: 16px;
  font-weight: 800;
  transition:
    border-color 160ms ease,
    background-color 160ms ease,
    transform 160ms ease;
}

.wechat-btn svg {
  width: 28px;
  height: 28px;
  color: #16c35b;
}

.wechat-btn:hover {
  border-color: rgba(0, 91, 171, 0.24);
  background: #ffffff;
  transform: translateY(-1px);
}

.login-footer {
  margin-top: 26px;
  color: #9aa8b8;
  text-align: center;
  font-size: 15px;
  font-weight: 600;
}

.auth-features {
  position: relative;
  z-index: 2;
  flex: 0 0 132px;
  padding: 0 320px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 -16px 44px rgba(26, 92, 150, 0.08);
  backdrop-filter: blur(14px);
}

@media (max-height: 960px) and (min-width: 1024px) {
  .auth-card-zone {
    padding-top: 24px;
    padding-bottom: 24px;
  }

  .card-inner {
    padding: 42px 86px 30px;
  }

  .login-head h2 {
    font-size: 34px;
  }

  .login-head p {
    margin-top: 16px;
    font-size: 16px;
  }

  .auth-form.mt-9,
  .auth-form.mt-8 {
    margin-top: 24px !important;
  }

  .input-wrap,
  .code-btn {
    height: 52px;
  }

  .form-field small {
    min-height: 16px;
    line-height: 16px;
  }

  .form-row {
    margin-bottom: 12px;
  }

  .agreement-row {
    margin-bottom: 12px;
  }

  .submit-btn {
    height: 54px;
  }

  .other-divider {
    margin: 20px 0 16px;
  }

  .wechat-btn {
    height: 52px;
  }

  .login-footer {
    margin-top: 16px;
  }
}

@media (max-height: 840px) and (min-width: 1024px) {
  .auth-features {
    flex-basis: 108px;
  }

  .card-inner {
    padding: 32px 76px 24px;
  }

  .login-head h2 {
    font-size: 30px;
  }

  .login-head p {
    margin-top: 12px;
  }
}

.agreement-dialog,
.forgot-dialog {
  width: min(460px, calc(100vw - 32px));
  border: 1px solid rgba(255, 255, 255, 0.76);
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.96);
  padding: 28px;
  box-shadow: 0 28px 80px rgba(0, 42, 82, 0.2);
}

.forgot-dialog {
  width: min(520px, calc(100vw - 32px));
}

.agreement-dialog h3,
.forgot-dialog h3 {
  margin: 0;
  color: #062b50;
  font-size: 22px;
  font-weight: 900;
}

.agreement-dialog p,
.forgot-dialog p {
  margin: 10px 0 0;
  color: #607184;
  font-size: 14px;
  line-height: 1.8;
}

.dialog-btn {
  height: 42px;
  cursor: pointer;
  border: 0;
  border-radius: 10px;
  padding: 0 18px;
  font-size: 14px;
  font-weight: 800;
}

.dialog-btn.is-ghost {
  background: #edf3f9;
  color: #607184;
}

.dialog-btn.is-primary {
  background: #005bab;
  color: #ffffff;
}

.dialog-close {
  display: inline-flex;
  width: 38px;
  height: 38px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 12px;
  background: #edf3f9;
  color: #607184;
}

.dialog-close svg {
  width: 22px;
  height: 22px;
}

@media (max-width: 1439px) {
  .auth-card-zone {
    padding: 28px 36px 28px 18px;
  }

  .card-inner {
    padding: 44px 58px 34px;
  }

  .login-head h2 {
    font-size: 32px;
  }

  .login-head p {
    margin-top: 18px;
    font-size: 16px;
  }

  .auth-features {
    flex-basis: 108px;
    padding: 0 180px;
  }
}

@media (max-width: 1023px) {
  .auth-page {
    overflow-y: auto;
  }

  .auth-main {
    min-height: 0;
    grid-template-columns: 1fr;
    overflow: visible;
  }

  .auth-card-zone {
    padding: 24px;
  }

  .card-inner {
    padding: 34px 24px 28px;
  }

  .auth-features {
    flex-basis: auto;
    height: auto;
    padding: 28px 24px 34px;
  }
}

@media (max-width: 560px) {
  .code-row {
    grid-template-columns: 1fr;
  }

  .card-inner {
    padding: 28px 18px 24px;
  }
}
</style>
