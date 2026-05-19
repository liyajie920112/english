import {
  ABNORMAL_ACTION,
  ABNORMAL_BEHAVIOR_TYPE,
  TTS_VOICE_CODE_MAP,
  type AbnormalBehaviorReportInput,
  type LoginInput,
  type LegalConsentInput,
  type RegisterInput,
  type ResetPasswordByCodeInput,
  type UpdateProfileInput,
  type VerifyResetCodeInput,
} from '@english/schemas';
import type { Transporter } from 'nodemailer';
import nodemailer from 'nodemailer';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { buildSessionCacheKey, buildUserActiveSessionKey, getRedisClient } from '../../lib/redis';
import {
  createSessionToken,
  decryptPhone,
  encryptPhone,
  extractBearerToken,
  hashPassword,
  hashPhone,
  verifyPassword,
} from '../../lib/auth';
import { SmsService } from './sms.service';
import { LegalDocumentsService } from '../legal-documents/legal-documents.service';

const AUTH_CODE_EXPIRE_MS = 5 * 60 * 1000;
const AUTH_CODE_COOLDOWN_MS = 60 * 1000;
const RESET_TOKEN_EXPIRE_MS = 10 * 60 * 1000;
const SESSION_EXPIRE_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_RENEW_THRESHOLD_MS = 3 * 24 * 60 * 60 * 1000;

const authCodeStore = new Map<
  string,
  {
    code: string;
    expiresAt: number;
    lastSentAt: number;
  }
>();

const passwordResetTokenStore = new Map<
  string,
  {
    token: string;
    expiresAt: number;
  }
>();

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  phoneHash: true,
  phoneEncrypted: true,
  emailHash: true,
  emailEncrypted: true,
  avatarUrl: true,
  settings: true,
  vipPermanent: true,
  vipExpireAt: true,
  vipLastCheckinAt: true,
} as const;

const TTS_VOICE_VALUE_TO_CODE = Object.fromEntries(
  Object.entries(TTS_VOICE_CODE_MAP).map(([code, voice]) => [voice, code]),
) as Record<string, keyof typeof TTS_VOICE_CODE_MAP>;

function normalizeUserTtsVoiceCode(value: string | null | undefined): keyof typeof TTS_VOICE_CODE_MAP {
  const normalized = String(value || '').trim();
  if (normalized in TTS_VOICE_CODE_MAP) {
    return normalized as keyof typeof TTS_VOICE_CODE_MAP;
  }
  if (normalized in TTS_VOICE_VALUE_TO_CODE) {
    return TTS_VOICE_VALUE_TO_CODE[normalized];
  }
  return 'us_female';
}

function isPhoneAccount(value: string) {
  return /^1\d{10}$/.test(value);
}

function isEmailAccount(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function maskPhoneAccount(phone: string) {
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

function maskEmailAccount(email: string) {
  const [name, domain] = email.split('@');
  if (!name || !domain) return '***';
  const visiblePrefix = name.slice(0, Math.min(2, name.length));
  return `${visiblePrefix}***@${domain}`;
}

function maskAccount(account: string) {
  if (isPhoneAccount(account)) return maskPhoneAccount(account);
  if (isEmailAccount(account)) return maskEmailAccount(account);
  return account;
}

function toIsoOrNull(value: unknown) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

type AccountType = 'phone' | 'email';

type CheckinPanel = {
  signedToday: boolean;
  streakDays: number;
  monthSignedDateKeys: string[];
  vipExpireAt: string | null;
  vipPermanent: boolean;
};

type ShanghaiDateParts = {
  year: number;
  month: number;
  day: number;
};

type UserPreferenceSettings = {
  appearance?: {
    themeMode?: 'light' | 'dark' | 'system';
    fontFamily?: 'system' | 'anonymouspro';
  };
  practice?: {
    answerDisplayStyle?: 'compact' | 'standard' | 'detailed';
    theme?: 'light' | 'dark' | 'lightEyeCare' | 'darkEyeCare';
    autoPlayCount?: number;
    correctReplayCount?: number;
    segmented?: boolean;
    ignoreCase?: boolean;
    ignorePersonNames?: boolean;
    autoShowAnswerAfter?: number | null;
    autoAddReviewAfter?: number | null;
  };
  pronunciation?: {
    ttsVoice?: string;
    ttsRate?: number;
    ttsVolume?: number;
  };
};

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function readUserPreferenceSettings(input: unknown): UserPreferenceSettings {
  if (!isObjectRecord(input)) return {};
  return input as UserPreferenceSettings;
}

function buildNextUserSettings(
  current: unknown,
  patch: {
    settings?: UserPreferenceSettings;
    ignoreCase?: boolean;
    ignorePersonNames?: boolean;
    autoShowAnswerAfter?: number | null;
    autoAddReviewAfter?: number | null;
    ttsVoice?: string;
  },
): UserPreferenceSettings {
  const currentSettings = readUserPreferenceSettings(current);
  const patchSettings = isObjectRecord(patch.settings) ? patch.settings : {};
  const patchPractice = patchSettings.practice || {};
  const patchPronunciation = patchSettings.pronunciation || {};
  const practice = {
    ...(currentSettings.practice || {}),
    ...patchPractice,
    ...(patch.ignoreCase !== undefined ? { ignoreCase: patch.ignoreCase } : {}),
    ...(patch.ignorePersonNames !== undefined ? { ignorePersonNames: patch.ignorePersonNames } : {}),
    ...(patch.autoShowAnswerAfter !== undefined ? { autoShowAnswerAfter: patch.autoShowAnswerAfter } : {}),
    ...(patch.autoAddReviewAfter !== undefined ? { autoAddReviewAfter: patch.autoAddReviewAfter } : {}),
  };
  const pronunciation = {
    ...(currentSettings.pronunciation || {}),
    ...patchPronunciation,
    ...(patch.ttsVoice !== undefined ? { ttsVoice: patch.ttsVoice } : {}),
  };
  return {
    ...currentSettings,
    ...patchSettings,
    practice,
    pronunciation,
  };
}

function publicUser(user: {
  id: number;
  name: string;
  phoneHash?: string | null;
  phoneEncrypted?: string | null;
  emailHash?: string | null;
  emailEncrypted?: string | null;
  avatarUrl: string | null;
  settings?: unknown;
  vipPermanent: boolean;
  vipExpireAt?: Date | null;
  vipLastCheckinAt?: Date | null;
  deletedAt?: Date | null;
  passwordHash?: string;
}) {
  const {
    id: _id,
    passwordHash: _passwordHash,
    deletedAt: _deletedAt,
    phoneHash: _phoneHash,
    emailHash: _emailHash,
    phoneEncrypted,
    emailEncrypted,
    settings: _settings,
    ...safeUser
  } = user;

  const decryptedPhone = decryptPhone(phoneEncrypted);
  const decryptedEmail = decryptPhone(emailEncrypted);
  const phone = decryptedPhone && isPhoneAccount(decryptedPhone) ? decryptedPhone : null;
  const email = decryptedEmail && isEmailAccount(decryptedEmail) ? decryptedEmail : null;
  // 兼容历史数据：邮箱曾落在 phoneEncrypted，读取时兜底。
  const legacyEmail = !email && decryptedPhone && isEmailAccount(decryptedPhone) ? decryptedPhone : null;
  const account = phone || email || legacyEmail;
  const maskedAccount = account ? maskAccount(account) : null;

  const settings = readUserPreferenceSettings(_settings);
  const practiceSettings = settings.practice || {};
  const pronunciationSettings = settings.pronunciation || {};
  const ignoreCase = practiceSettings.ignoreCase ?? true;
  const ignorePersonNames = practiceSettings.ignorePersonNames ?? false;
  const autoShowAnswerAfter = practiceSettings.autoShowAnswerAfter ?? null;
  const autoAddReviewAfter = practiceSettings.autoAddReviewAfter ?? null;
  const ttsVoice = normalizeUserTtsVoiceCode(pronunciationSettings.ttsVoice);
  const mergedSettings: UserPreferenceSettings = {
    ...settings,
    practice: {
      ...practiceSettings,
      ignoreCase,
      ignorePersonNames,
      autoShowAnswerAfter,
      autoAddReviewAfter,
    },
    pronunciation: {
      ...pronunciationSettings,
      ttsVoice,
    },
  };

  return {
    ...safeUser,
    settings: mergedSettings,
    email: email || legacyEmail ? maskAccount(email || legacyEmail || '') : null,
    phone: maskedAccount,
    account: maskedAccount,
    ignoreCase,
    ignorePersonNames,
    autoShowAnswerAfter,
    autoAddReviewAfter,
    ttsVoice,
    vipPermanent: safeUser.vipPermanent,
    vipExpireAt: toIsoOrNull(safeUser.vipExpireAt),
    vipLastCheckinAt: toIsoOrNull(safeUser.vipLastCheckinAt),
  };
}

export class AuthService {
  private mailTransporter: Transporter | null = null;
  private readonly smsService = new SmsService();
  private readonly legalDocumentsService = new LegalDocumentsService();

  private buildAppConfig() {
    return {
      freeDailyQuotaSeconds: Math.max(0, env.freeDailyQuotaSeconds),
      dailyQuotaEnabled: true,
      chapterSecureModeEnabled: env.chapterSecureModeEnabled,
      chapterSecureFallbackEnabled: env.chapterSecureForceFallback,
    };
  }

  private buildLegalHeaderContext(headers?: Record<string, string | undefined>) {
    return {
      'x-forwarded-for': headers?.['x-forwarded-for'],
      'x-real-ip': headers?.['x-real-ip'],
      'user-agent': headers?.['user-agent'],
    };
  }

  private async resolveLegalStatusAfterAuth(
    userId: number,
    legalConsent?: LegalConsentInput,
    headers?: Record<string, string | undefined>,
  ) {
    if (legalConsent) {
      const result = await this.legalDocumentsService.consent(userId, legalConsent, this.buildLegalHeaderContext(headers));
      return result.legalStatus;
    }
    return this.legalDocumentsService.getUserLegalStatus(userId);
  }

  private formatShanghaiDayKey(date: Date) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }

  private getShanghaiDateParts(date: Date): ShanghaiDateParts {
    const [year, month, day] = this.formatShanghaiDayKey(date).split('-').map((item) => Number(item));
    return { year: year || 0, month: month || 1, day: day || 1 };
  }

  private toMonthKey(year: number, month: number) {
    return `${year}-${String(month).padStart(2, '0')}`;
  }

  private previousMonth(year: number, month: number) {
    if (month === 1) return { year: year - 1, month: 12 };
    return { year, month: month - 1 };
  }

  private monthBefore(year: number, month: number, monthsBack: number) {
    let cursorYear = year;
    let cursorMonth = month;
    for (let i = 0; i < monthsBack; i += 1) {
      const prev = this.previousMonth(cursorYear, cursorMonth);
      cursorYear = prev.year;
      cursorMonth = prev.month;
    }
    return { year: cursorYear, month: cursorMonth };
  }

  private daysInMonth(year: number, month: number) {
    return new Date(year, month, 0).getDate();
  }

  private normalizeBitString(dayBits?: string | null) {
    const normalized = String(dayBits || '').replace(/[^01]/g, '');
    if (normalized.length >= 31) return normalized.slice(0, 31);
    return `${normalized}${'0'.repeat(31 - normalized.length)}`;
  }

  private isSignedInBits(dayBits: string, day: number) {
    if (day < 1 || day > 31) return false;
    return this.normalizeBitString(dayBits).charAt(day - 1) === '1';
  }

  private setSignedDay(dayBits: string, day: number) {
    const current = this.normalizeBitString(dayBits).split('');
    if (day >= 1 && day <= 31) {
      current[day - 1] = '1';
    }
    return current.join('');
  }

  private expandMonthSignedDateKeys(year: number, month: number, dayBits: string) {
    const bits = this.normalizeBitString(dayBits);
    const maxDay = this.daysInMonth(year, month);
    const monthKey = this.toMonthKey(year, month);
    const signed: string[] = [];
    for (let day = 1; day <= maxDay; day += 1) {
      if (bits.charAt(day - 1) === '1') {
        signed.push(`${monthKey}-${String(day).padStart(2, '0')}`);
      }
    }
    return signed;
  }

  private calcStreakDaysFromMonthBits(
    monthBitsMap: Map<string, string>,
    today: ShanghaiDateParts,
    maxMonths = 12,
  ) {
    let streakDays = 0;
    let cursorYear = today.year;
    let cursorMonth = today.month;
    let cursorDay = today.day;
    let traversedMonths = 0;

    while (traversedMonths < maxMonths) {
      const monthKey = this.toMonthKey(cursorYear, cursorMonth);
      const bits = monthBitsMap.get(monthKey);
      if (!bits) break;

      if (!this.isSignedInBits(bits, cursorDay)) break;
      streakDays += 1;
      cursorDay -= 1;

      if (cursorDay === 0) {
        const prev = this.previousMonth(cursorYear, cursorMonth);
        cursorYear = prev.year;
        cursorMonth = prev.month;
        cursorDay = this.daysInMonth(cursorYear, cursorMonth);
        traversedMonths += 1;
      }
    }

    return streakDays;
  }

  private async cleanupOldCheckins(userId: number, today: ShanghaiDateParts) {
    const keepFrom = this.monthBefore(today.year, today.month, 11);
    const keepFromMonthKey = this.toMonthKey(keepFrom.year, keepFrom.month);
    await prisma.userCheckin.deleteMany({
      where: {
        userId,
        monthKey: { lt: keepFromMonthKey },
      },
    });
  }

  private getShanghaiDayEnd(date: Date) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(date)
      .split('-')
      .map((item) => Number(item));
    const [year, month, day] = parts;
    if (!year || !month || !day) return new Date(date);
    return new Date(Date.UTC(year, month - 1, day, 15, 59, 59, 999));
  }

  private resolvePanelMonth(input?: { year?: number; month?: number }) {
    const now = new Date();
    const fallbackYear = Number(this.formatShanghaiDayKey(now).slice(0, 4));
    const fallbackMonth = Number(this.formatShanghaiDayKey(now).slice(5, 7));
    const year = Number.isFinite(input?.year) ? Number(input?.year) : fallbackYear;
    const month = Number.isFinite(input?.month) ? Number(input?.month) : fallbackMonth;
    if (year < 2000 || year > 3000 || month < 1 || month > 12) {
      throw new HttpError(400, '年月参数不合法');
    }
    return { year, month };
  }

  private async buildCheckinPanel(
    user: { id: number; vipPermanent: boolean; vipExpireAt?: Date | null },
    options?: { year?: number; month?: number },
  ): Promise<CheckinPanel> {
    const { year, month } = this.resolvePanelMonth(options);
    const now = new Date();
    const today = this.getShanghaiDateParts(now);
    const todayMonthKey = this.toMonthKey(today.year, today.month);
    const panelMonthKey = this.toMonthKey(year, month);

    await this.cleanupOldCheckins(user.id, today);

    const keepFrom = this.monthBefore(today.year, today.month, 11);
    const keepFromMonthKey = this.toMonthKey(keepFrom.year, keepFrom.month);

    const records = await prisma.userCheckin.findMany({
      where: {
        userId: user.id,
        monthKey: {
          gte: keepFromMonthKey,
          lte: todayMonthKey,
        },
      },
      select: {
        monthKey: true,
        dayBits: true,
      },
      orderBy: {
        monthKey: 'desc',
      },
    });

    const monthBitsMap = new Map(records.map((item) => [item.monthKey, this.normalizeBitString(item.dayBits)]));
    const todayMonthBits = monthBitsMap.get(todayMonthKey) || this.normalizeBitString('');
    const signedToday = this.isSignedInBits(todayMonthBits, today.day);
    const streakDays = this.calcStreakDaysFromMonthBits(monthBitsMap, today);
    const panelMonthBits = monthBitsMap.get(panelMonthKey) || this.normalizeBitString('');
    const monthSignedDateKeys = this.expandMonthSignedDateKeys(year, month, panelMonthBits);

    return {
      signedToday,
      streakDays,
      monthSignedDateKeys,
      vipExpireAt: toIsoOrNull(user.vipExpireAt),
      vipPermanent: user.vipPermanent,
    };
  }

  private normalizeAccount(account: string) {
    const trimmed = account.trim();
    return isEmailAccount(trimmed) ? trimmed.toLowerCase() : trimmed;
  }

  private resolveAccount(account: string) {
    const normalized = this.normalizeAccount(account);
    if (isPhoneAccount(normalized)) {
      return { account: normalized, accountType: 'phone' as const };
    }
    if (isEmailAccount(normalized)) {
      return { account: normalized, accountType: 'email' as const };
    }
    throw new HttpError(400, '请输入正确的手机号或邮箱');
  }

  private assertAuthCode(account: string, code: string, accountType: AccountType) {
    const normalizedAccount = this.normalizeAccount(account);
    const now = Date.now();
    const record = authCodeStore.get(normalizedAccount);
    const inputCode = code.trim();

    if (record && record.expiresAt >= now && record.code === inputCode) {
      authCodeStore.delete(normalizedAccount);
      return;
    }

    const allowTestFallback = accountType === 'phone' && env.authSmsAllowTestFallback && (env.isDevelopment || env.isTest);
    if (!allowTestFallback || inputCode !== env.authSmsTestCode) {
      throw new HttpError(401, '验证码错误');
    }
  }

  private generateVerifyCode() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  private maskAccount(account: string) {
    if (isPhoneAccount(account)) {
      return `${account.slice(0, 3)}****${account.slice(-4)}`;
    }
    const [name, domain] = account.split('@');
    if (!name || !domain) return '***';
    const maskedName = `${name.slice(0, 2)}***`;
    return `${maskedName}@${domain}`;
  }

  private getMailTransporter() {
    if (this.mailTransporter) return this.mailTransporter;

    if (
      !env.authEmailSmtpHost ||
      !Number.isFinite(env.authEmailSmtpPort) ||
      !env.authEmailSmtpUser ||
      !env.authEmailSmtpPass ||
      !env.authEmailFrom
    ) {
      throw new HttpError(
        500,
        '邮箱验证码服务未配置，请先设置 AUTH_EMAIL_SMTP_HOST/PORT/USER/PASS/FROM',
      );
    }

    this.mailTransporter = nodemailer.createTransport({
      host: env.authEmailSmtpHost,
      port: env.authEmailSmtpPort,
      secure: env.authEmailSmtpSecure,
      auth: {
        user: env.authEmailSmtpUser,
        pass: env.authEmailSmtpPass,
      },
    });

    return this.mailTransporter;
  }

  private async sendEmailCode(email: string, code: string) {
    const transporter = this.getMailTransporter();

    await transporter.sendMail({
      from: env.authEmailFrom,
      to: email,
      subject: env.authEmailCodeSubject,
      text: `您的验证码为 ${code}，5 分钟内有效。`,
      html: `<div style="font-family:Arial,Helvetica,sans-serif;color:#222">
  <p>您的验证码为：</p>
  <p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:8px 0">${code}</p>
  <p style="color:#666">5 分钟内有效，请勿泄露给他人。</p>
</div>`,
    });
  }

  private createResetToken() {
    return createSessionToken();
  }

  async sendSmsCode(dto: { account: string; scene?: 'login' | 'register' | 'reset-password' }) {
    const { account, accountType } = this.resolveAccount(dto.account);
    const scene = dto.scene || 'login';
    if (accountType === 'phone') {
      this.smsService.assertSmsSendReady();
    }
    const existingUser = await this.findUserByAccount(account);

    if (scene === 'register' && existingUser) {
      throw new HttpError(409, '手机号/邮箱已注册，请直接登录');
    }
    if (scene === 'reset-password' && !existingUser) {
      throw new HttpError(404, '账号未注册，请先注册账号');
    }

    const now = Date.now();
    const existing = authCodeStore.get(account);
    if (existing) {
      const cooldownRemaining = AUTH_CODE_COOLDOWN_MS - (now - existing.lastSentAt);
      if (cooldownRemaining > 0) {
        throw new HttpError(429, `请在 ${Math.ceil(cooldownRemaining / 1000)} 秒后重试`);
      }
    }

    const channel = accountType === 'email' ? 'email' : 'sms';
    const code = this.generateVerifyCode();

    if (channel === 'email') {
      await this.sendEmailCode(account, code);
      console.info(`[auth:email] scene=${scene} email=${this.maskAccount(account)} code=${code}`);
    } else {
      await this.smsService.sendCode({
        phone: account,
        code,
        scene,
      });
      console.info(`[auth:sms] scene=${scene} phone=${this.maskAccount(account)} code=${code}`);
    }

    authCodeStore.set(account, {
      code,
      expiresAt: now + AUTH_CODE_EXPIRE_MS,
      lastSentAt: now,
    });

    return {
      success: true,
      retryAfterSeconds: Math.ceil(AUTH_CODE_COOLDOWN_MS / 1000),
      expireAfterSeconds: Math.ceil(AUTH_CODE_EXPIRE_MS / 1000),
      channel,
    };
  }

  private createUserNameByAccount(account: string) {
    if (isPhoneAccount(account)) {
      return `用户${account.slice(-4)}`;
    }
    const name = account.split('@')[0] || '用户';
    return name.slice(0, 16) || '用户';
  }

  private async getPublicUserById(id: number) {
    const user = await prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });
    if (!user) throw new HttpError(404, '用户不存在');
    return publicUser(user);
  }

  private async upgradeLegacyAccountStorage(
    user: {
      id: number;
      phoneHash?: string | null;
      phoneEncrypted?: string | null;
      emailHash?: string | null;
      emailEncrypted?: string | null;
    },
    normalizedAccount: string,
    accountType: AccountType,
  ) {
    const patch: {
      phoneHash?: string | null;
      phoneEncrypted?: string | null;
      emailHash?: string | null;
      emailEncrypted?: string | null;
    } = {};

    if (accountType === 'phone') {
      if (!user.phoneHash) {
        patch.phoneHash = hashPhone(normalizedAccount);
      }
      if (!user.phoneEncrypted || decryptPhone(user.phoneEncrypted) !== normalizedAccount) {
        patch.phoneEncrypted = encryptPhone(normalizedAccount);
      }
    } else {
      if (!user.emailHash) {
        patch.emailHash = hashPhone(normalizedAccount);
      }
      if (!user.emailEncrypted || decryptPhone(user.emailEncrypted) !== normalizedAccount) {
        patch.emailEncrypted = encryptPhone(normalizedAccount);
      }
      const legacyPhoneValue = decryptPhone(user.phoneEncrypted);
      if (legacyPhoneValue && legacyPhoneValue === normalizedAccount && !isPhoneAccount(legacyPhoneValue)) {
        patch.phoneHash = null;
        patch.phoneEncrypted = null;
      }
    }

    if (Object.keys(patch).length) {
      await prisma.user.update({ where: { id: user.id }, data: patch });
    }
  }

  private async findUserByAccount(account: string) {
    const { accountType } = this.resolveAccount(account);
    const accountHash = hashPhone(account);
    const select = { ...USER_PUBLIC_SELECT, deletedAt: true, passwordHash: true };

    let user =
      accountType === 'phone'
        ? await prisma.user.findFirst({
            where: {
              deletedAt: null,
              phoneHash: accountHash,
            },
            select,
          })
        : await prisma.user.findFirst({
            where: {
              deletedAt: null,
              emailHash: accountHash,
            },
            select,
          });

    if (!user && accountType === 'phone') {
      const candidates = await prisma.user.findMany({
        where: { deletedAt: null, phoneHash: null, phoneEncrypted: { not: null } },
        select,
      });
      user = candidates.find((item) => decryptPhone(item.phoneEncrypted) === account) || null;
    }

    if (!user && accountType === 'email') {
      const candidates = await prisma.user.findMany({
        where: { deletedAt: null, emailHash: null, emailEncrypted: { not: null } },
        select,
      });
      user = candidates.find((item) => decryptPhone(item.emailEncrypted) === account) || null;
    }

    if (!user && accountType === 'email') {
      // 兼容旧数据：邮箱曾写入 phoneHash/phoneEncrypted。
      const legacyUser = await prisma.user.findFirst({
        where: {
          deletedAt: null,
          phoneHash: accountHash,
        },
        select,
      });
      if (legacyUser && decryptPhone(legacyUser.phoneEncrypted) === account) {
        user = legacyUser;
      }

      if (!user) {
        const legacyCandidates = await prisma.user.findMany({
          where: { deletedAt: null, phoneHash: null, phoneEncrypted: { not: null } },
          select,
        });
        user =
          legacyCandidates.find((item) => {
            const decrypted = decryptPhone(item.phoneEncrypted);
            return !!decrypted && isEmailAccount(decrypted) && decrypted === account;
          }) || null;
      }
    }

    return user;
  }

  async register(dto: RegisterInput) {
    const account = this.normalizeAccount(dto.phone);
    const accountHash = hashPhone(account);

    const exists = await prisma.user.findFirst({
      where: {
        deletedAt: null,
        phoneHash: accountHash,
      },
      select: { id: true },
    });

    if (exists) throw new HttpError(409, '手机号/邮箱已注册');

    const user = await prisma.user.create({
      data: {
        name: dto.name,
        phoneHash: accountHash,
        phoneEncrypted: encryptPhone(account),
        avatarUrl: dto.avatarUrl ?? null,
        passwordHash: hashPassword(dto.password),
      },
      select: USER_PUBLIC_SELECT,
    });

    const token = await this.createSession(user.id);
    return { token, user: publicUser(user), legalStatus: await this.legalDocumentsService.getUserLegalStatus(user.id) };
  }

  async login(dto: LoginInput) {
    return this.loginByPhonePassword({ account: dto.phone, password: dto.password });
  }

  async registerByPhone(
    dto: { account: string; code: string; password: string; legalConsent?: LegalConsentInput },
    headers?: Record<string, string | undefined>,
  ) {
    const { account, accountType } = this.resolveAccount(dto.account);
    const accountHash = hashPhone(account);
    this.assertAuthCode(account, dto.code, accountType);

    const exists = await this.findUserByAccount(account);
    if (exists) throw new HttpError(409, '手机号/邮箱已注册');

    const user = await prisma.user.create({
      data: {
        name: this.createUserNameByAccount(account),
        ...(accountType === 'phone'
          ? {
              phoneHash: accountHash,
              phoneEncrypted: encryptPhone(account),
            }
          : {
              emailHash: accountHash,
              emailEncrypted: encryptPhone(account),
            }),
        avatarUrl: null,
        passwordHash: hashPassword(dto.password),
      },
      select: USER_PUBLIC_SELECT,
    });

    const token = await this.createSession(user.id);
    return {
      token,
      user: publicUser(user),
      legalStatus: await this.resolveLegalStatusAfterAuth(user.id, dto.legalConsent, headers),
    };
  }

  async loginByPhonePassword(
    dto: { account: string; password: string; legalConsent?: LegalConsentInput },
    headers?: Record<string, string | undefined>,
  ) {
    const { account, accountType } = this.resolveAccount(dto.account);

    const user = await this.findUserByAccount(account);

    if (!user?.passwordHash || user.deletedAt || !verifyPassword(dto.password, user.passwordHash)) {
      throw new HttpError(401, '手机号/邮箱或密码错误');
    }

    await this.upgradeLegacyAccountStorage(user, account, accountType);

    const token = await this.createSession(user.id);
    return {
      token,
      user: await this.getPublicUserById(user.id),
      legalStatus: await this.resolveLegalStatusAfterAuth(user.id, dto.legalConsent, headers),
    };
  }

  async loginByPhoneCode(
    dto: { account: string; code: string; legalConsent?: LegalConsentInput },
    headers?: Record<string, string | undefined>,
  ) {
    const { account, accountType } = this.resolveAccount(dto.account);
    this.assertAuthCode(account, dto.code, accountType);

    const user = await this.findUserByAccount(account);

    if (!user) {
      throw new HttpError(404, '账号未注册，请先注册账号');
    }

    await this.upgradeLegacyAccountStorage(user, account, accountType);

    const token = await this.createSession(user.id);
    return {
      token,
      user: await this.getPublicUserById(user.id),
      legalStatus: await this.resolveLegalStatusAfterAuth(user.id, dto.legalConsent, headers),
    };
  }

  async verifyResetCode(dto: VerifyResetCodeInput) {
    const { account, accountType } = this.resolveAccount(dto.account);
    this.assertAuthCode(account, dto.code, accountType);

    const user = await this.findUserByAccount(account);
    if (!user) {
      throw new HttpError(404, '账号未注册，请先注册账号');
    }

    const resetToken = this.createResetToken();
    passwordResetTokenStore.set(account, {
      token: resetToken,
      expiresAt: Date.now() + RESET_TOKEN_EXPIRE_MS,
    });

    return {
      success: true,
      resetToken,
      expireAfterSeconds: Math.ceil(RESET_TOKEN_EXPIRE_MS / 1000),
    };
  }

  async resetPasswordByCode(dto: ResetPasswordByCodeInput) {
    const { account } = this.resolveAccount(dto.account);
    const user = await this.findUserByAccount(account);
    if (!user) {
      throw new HttpError(404, '账号未注册，请先注册账号');
    }

    const record = passwordResetTokenStore.get(account);
    const now = Date.now();
    if (!record || record.expiresAt < now || record.token !== dto.resetToken.trim()) {
      throw new HttpError(401, '重置凭证无效或已过期，请重新验证验证码');
    }

    passwordResetTokenStore.delete(account);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: hashPassword(dto.password),
        },
      }),
      prisma.userSession.deleteMany({
        where: { userId: user.id },
      }),
    ]);

    return { success: true };
  }

  async me(authorization?: string | null) {
    const user = await this.requireSessionUser(authorization, { skipCache: true });
    return {
      user: publicUser(user),
      appConfig: this.buildAppConfig(),
      legalStatus: await this.legalDocumentsService.getUserLegalStatus(user.id),
    };
  }

  async updateMe(authorization: string | null | undefined, dto: UpdateProfileInput) {
    const user = await this.requireSessionUser(authorization, { skipCache: true });
    const settingsPatch = (dto as UpdateProfileInput & { settings?: UserPreferenceSettings }).settings;
    const nextSettings = buildNextUserSettings(user.settings, {
      settings: settingsPatch,
      ignoreCase: dto.ignoreCase,
      ignorePersonNames: dto.ignorePersonNames,
      autoShowAnswerAfter: dto.autoShowAnswerAfter,
      autoAddReviewAfter: dto.autoAddReviewAfter,
      ttsVoice: dto.ttsVoice,
    });
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl ?? null } : {}),
        settings: nextSettings,
      },
      select: USER_PUBLIC_SELECT,
    });
    return publicUser(updated);
  }

  async getCheckinPanel(authorization?: string | null, options?: { year?: number; month?: number }) {
    const user = await this.requireSessionUser(authorization);
    return this.buildCheckinPanel(user, options);
  }

  async checkinVip(authorization?: string | null) {
    const user = await this.requireSessionUser(authorization);
    const now = new Date();
    const today = this.getShanghaiDateParts(now);
    const monthKey = this.toMonthKey(today.year, today.month);
    const todayEnd = this.getShanghaiDayEnd(now);

    await this.cleanupOldCheckins(user.id, today);

    const { updated, alreadyCheckedIn } = await prisma.$transaction(async (tx) => {
      const existing = await tx.userCheckin.findUnique({
        where: { userId_monthKey: { userId: user.id, monthKey } },
        select: { id: true, dayBits: true },
      });

      const existedSignedToday = existing ? this.isSignedInBits(existing.dayBits, today.day) : false;
      if (!existedSignedToday) {
        if (existing) {
          await tx.userCheckin.update({
            where: { id: existing.id },
            data: {
              dayBits: this.setSignedDay(existing.dayBits, today.day),
            },
          });
        } else {
          await tx.userCheckin.create({
            data: {
              userId: user.id,
              monthKey,
              dayBits: this.setSignedDay(this.normalizeBitString(''), today.day),
            },
          });
        }
      }


      const next = await tx.user.update({
        where: { id: user.id },
        data: {
          vipLastCheckinAt: now,
          ...(user.vipPermanent
            ? {}
            : {
                vipExpireAt: user.vipExpireAt && user.vipExpireAt > todayEnd ? user.vipExpireAt : todayEnd,
              }),
        },
        select: USER_PUBLIC_SELECT,
      });

      return { updated: next, alreadyCheckedIn: existedSignedToday };
    });

    const checkinPanel = await this.buildCheckinPanel(updated);

    return {
      success: true,
      alreadyCheckedIn,
      user: publicUser(updated),
      checkinPanel,
    };
  }

  async reportAbnormalBehavior(authorization: string | null | undefined, input: AbnormalBehaviorReportInput) {
    if (!env.abnormalGuardEnabled) {
      return { success: true, action: null };
    }

    const token = extractBearerToken(authorization);
    if (!token) throw new HttpError(401, '未登录');

    const user = await this.requireSessionUser(authorization, { skipCache: true });
    await prisma.userSession.deleteMany({ where: { token } });
    await this.deleteSessionCache(token);
    await this.deleteActiveSessionToken(user.id, token);

    const normalizedSignals = Array.from(
      new Set((input.signals || []).map((item) => String(item).trim()).filter(Boolean)),
    ).slice(0, 20);

    console.warn(
      JSON.stringify({
        event: 'abnormal_behavior_terminated',
        userId: user.id,
        type: input.type || ABNORMAL_BEHAVIOR_TYPE.DEVTOOLS,
        action: ABNORMAL_ACTION.TERMINATE_SESSION,
        score: input.score,
        signals: normalizedSignals,
        detectedAt: input.detectedAt,
        clientFingerprint: input.clientFingerprint || null,
        terminatedAt: new Date().toISOString(),
      }),
    );

    return {
      success: true,
      action: ABNORMAL_ACTION.TERMINATE_SESSION,
      type: input.type || ABNORMAL_BEHAVIOR_TYPE.DEVTOOLS,
    };
  }

  async logout(authorization?: string | null) {
    const token = extractBearerToken(authorization);
    if (!token) throw new HttpError(401, '未登录');
    const currentSession = await prisma.userSession.findUnique({
      where: { token },
      select: { userId: true },
    });
    await prisma.userSession.deleteMany({ where: { token } });
    await this.deleteSessionCache(token);
    if (currentSession?.userId) {
      await this.deleteActiveSessionToken(currentSession.userId, token);
    }
    return { success: true };
  }

  async requireUser(authorization?: string | null) {
    return this.requireSessionUser(authorization);
  }

  private async requireSessionUser(authorization?: string | null, options?: { skipCache?: boolean }) {
    const token = extractBearerToken(authorization);
    if (!token) throw new HttpError(401, '未登录');

    if (!options?.skipCache) {
      const cached = await this.getCachedSessionUser(token);
      if (cached) {
        await this.ensureSingleActiveSession(cached.id, token);
        return cached;
      }
    }

    const session = await prisma.userSession.findUnique({
      where: { token },
      include: {
        user: {
          select: {
            ...USER_PUBLIC_SELECT,
            deletedAt: true,
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date() || !session.user || session.user.deletedAt) {
      throw new HttpError(401, '登录已失效');
    }

    await this.ensureSingleActiveSession(session.user.id, token);

    const nextExpiresAt = await this.refreshSessionIfNeeded(token, session.expiresAt);
    await this.setActiveSessionToken(session.user.id, token, nextExpiresAt);
    await this.cacheSessionUser(token, session.user, nextExpiresAt);
    return session.user;
  }

  private async createSession(userId: number) {
    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_EXPIRE_MS);
    const oldActiveToken = await this.getActiveSessionToken(userId);
    await prisma.$transaction(async (tx) => {
      await tx.userSession.deleteMany({ where: { userId } });
      await tx.userSession.create({ data: { token, userId, expiresAt } });
    });
    if (oldActiveToken && oldActiveToken !== token) {
      await this.deleteSessionCache(oldActiveToken);
    }
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...USER_PUBLIC_SELECT,
        deletedAt: true,
      },
    });
    if (user && !user.deletedAt) {
      await this.cacheSessionUser(token, user, expiresAt);
    }
    await this.setActiveSessionToken(userId, token, expiresAt);
    return token;
  }

  private async refreshSessionIfNeeded(token: string, expiresAt: Date) {
    const remainingMs = expiresAt.getTime() - Date.now();
    if (remainingMs >= SESSION_RENEW_THRESHOLD_MS) return expiresAt;
    const nextExpiresAt = new Date(Date.now() + SESSION_EXPIRE_MS);
    await prisma.userSession.update({
      where: { token },
      data: { expiresAt: nextExpiresAt },
    });
    return nextExpiresAt;
  }

  private async getCachedSessionUser(token: string) {
    const redis = getRedisClient();
    if (!redis) return null;
    try {
      await redis.connect().catch(() => undefined);
      const raw = await redis.get(buildSessionCacheKey(token));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        expiresAt: string;
        user: Record<string, unknown>;
      };
      if (!parsed?.expiresAt || !parsed?.user) return null;
      if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
        await this.deleteSessionCache(token);
        return null;
      }
      return parsed.user as {
        id: number;
        name: string;
        phoneHash?: string | null;
        phoneEncrypted?: string | null;
        emailHash?: string | null;
        emailEncrypted?: string | null;
        avatarUrl: string | null;
        settings?: unknown;
        vipPermanent: boolean;
        vipExpireAt?: Date | null;
        vipLastCheckinAt?: Date | null;
        deletedAt?: Date | null;
        passwordHash?: string;
      };
    } catch {
      return null;
    }
  }

  private async cacheSessionUser(
    token: string,
    user: {
      id: number;
      name: string;
      phoneHash?: string | null;
      phoneEncrypted?: string | null;
      emailHash?: string | null;
      emailEncrypted?: string | null;
      avatarUrl: string | null;
      settings?: unknown;
      vipPermanent: boolean;
      vipExpireAt?: Date | null;
      vipLastCheckinAt?: Date | null;
      deletedAt?: Date | null;
      passwordHash?: string;
    },
    expiresAt: Date,
  ) {
    const redis = getRedisClient();
    if (!redis) return;
    const ttlBySession = Math.floor((expiresAt.getTime() - Date.now()) / 1000);
    const ttl = Math.max(1, Math.min(ttlBySession, Math.max(60, env.redisSessionTtlSeconds)));
    const { settings: _settings, ...cacheUser } = user;
    try {
      await redis.connect().catch(() => undefined);
      await redis.set(
        buildSessionCacheKey(token),
        JSON.stringify({ expiresAt: expiresAt.toISOString(), user: cacheUser }),
        'EX',
        ttl,
      );
    } catch {
      // 静默降级回 DB
    }
  }

  private async deleteSessionCache(token: string) {
    const redis = getRedisClient();
    if (!redis) return;
    try {
      await redis.connect().catch(() => undefined);
      await redis.del(buildSessionCacheKey(token));
    } catch {
      // ignore
    }
  }

  private async getActiveSessionToken(userId: number) {
    const redis = getRedisClient();
    if (!redis) return null;
    try {
      await redis.connect().catch(() => undefined);
      return (await redis.get(buildUserActiveSessionKey(userId))) || null;
    } catch {
      return null;
    }
  }

  private async setActiveSessionToken(userId: number, token: string, expiresAt: Date) {
    const redis = getRedisClient();
    if (!redis) return;
    const ttlBySession = Math.floor((expiresAt.getTime() - Date.now()) / 1000);
    const ttl = Math.max(1, Math.min(ttlBySession, Math.max(60, env.redisSessionTtlSeconds)));
    try {
      await redis.connect().catch(() => undefined);
      await redis.set(buildUserActiveSessionKey(userId), token, 'EX', ttl);
    } catch {
      // ignore
    }
  }

  private async deleteActiveSessionToken(userId: number, token: string) {
    const redis = getRedisClient();
    if (!redis) return;
    try {
      await redis.connect().catch(() => undefined);
      const key = buildUserActiveSessionKey(userId);
      const current = await redis.get(key);
      if (current === token) {
        await redis.del(key);
      }
    } catch {
      // ignore
    }
  }

  private async ensureSingleActiveSession(userId: number, token: string) {
    const activeToken = await this.getActiveSessionToken(userId);
    if (!activeToken) {
      const session = await prisma.userSession.findUnique({
        where: { token },
        select: { expiresAt: true },
      });
      if (session?.expiresAt) {
        await this.setActiveSessionToken(userId, token, session.expiresAt);
      }
      return;
    }
    if (activeToken !== token) {
      await this.deleteSessionCache(token);
      throw new HttpError(401, '账号已在其他设备登录，请重新登录');
    }
  }
}
