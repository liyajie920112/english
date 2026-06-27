import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';

const currentFileDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(currentFileDir, '../..');
const resolvedMode = (
  process.env.APP_RUNTIME_ENV?.trim() ||
  process.env.NODE_ENV?.trim() ||
  'development'
).toLowerCase();
const envFileNames = [
  '.env',
  '.env.local',
  `.env.${resolvedMode}`,
  `.env.${resolvedMode}.local`,
];
const envDirs = Array.from(new Set([resolve(process.cwd()), appDir]));

for (const envDir of envDirs) {
  for (const envFileName of envFileNames) {
    const envPath = resolve(envDir, envFileName);
    if (existsSync(envPath)) {
      config({ path: envPath, override: true });
    }
  }
}

const parsedAdminPhones = (process.env.ADMIN_PHONES?.split(',') || process.env.ADMIN_EMAILS?.split(',') || [])
  .map((item) => item.trim())
  .filter((item) => /^1\d{10}$/.test(item));
const runtimeEnv = (process.env.APP_RUNTIME_ENV?.trim() || process.env.NODE_ENV?.trim() || resolvedMode).toLowerCase();

export const env = {
  runtimeEnv,
  isDevelopment: runtimeEnv === 'development',
  isProduction: runtimeEnv === 'production',
  isTest: runtimeEnv === 'test',
  port: Number(process.env.PORT || 3000),
  databaseUrl:
    process.env.DATABASE_URL?.trim() ||
    'postgresql://postgres:postgres@localhost:5432/english_practice?schema=public',
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || process.env.DEEPSEEK_API_KEY?.trim() || '',
  openaiBaseUrl:
    (process.env.OPENAI_BASE_URL?.trim() ||
      process.env.DEEPSEEK_BASE_URL?.trim() ||
      'https://api.deepseek.com').replace(/\/$/, ''),
  openaiModel:
    process.env.OPENAI_MODEL?.trim() || process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-v3.2',
  openaiTimeoutMs: Number(process.env.OPENAI_TIMEOUT_MS || 360000),
  bigmodelApiKey: process.env.BIGMODEL_API_KEY?.trim() || process.env.ZHIPU_API_KEY?.trim() || '',
  bigmodelBaseUrl:
    (process.env.BIGMODEL_BASE_URL?.trim() || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/$/, ''),
  bigmodelImageModel: process.env.BIGMODEL_IMAGE_MODEL?.trim() || 'cogview-3-flash',
  bigmodelTimeoutMs: Number(process.env.BIGMODEL_TIMEOUT_MS || 60000),
  spacyAnalyzeUrl:
    process.env.SPACY_ANALYZE_URL?.trim() || 'http://127.0.0.1:8000/analyze?fields=spacy',
  spacyAnalyzeBatchUrl:
    process.env.SPACY_ANALYZE_BATCH_URL?.trim() || 'http://127.0.0.1:8000/analyze/batch',
  spacyTimeoutMs: Number(process.env.SPACY_TIMEOUT_MS || 360000),
  authEmailSmtpHost: process.env.AUTH_EMAIL_SMTP_HOST?.trim() || '',
  authEmailSmtpPort: Number(process.env.AUTH_EMAIL_SMTP_PORT || 587),
  authEmailSmtpSecure: process.env.AUTH_EMAIL_SMTP_SECURE === 'true',
  authEmailSmtpUser: process.env.AUTH_EMAIL_SMTP_USER?.trim() || '',
  authEmailSmtpPass: process.env.AUTH_EMAIL_SMTP_PASS?.trim() || '',
  authEmailFrom: process.env.AUTH_EMAIL_FROM?.trim() || '',
  authEmailCodeSubject: process.env.AUTH_EMAIL_CODE_SUBJECT?.trim() || '【小鸟英语】验证码',
  capSecretKey: process.env.CAP_SECRET_KEY?.trim() || '',
  capSiteverifyUrl: process.env.CAP_SITEVERIFY_URL?.trim() || '',
  courseRequestToEmail: process.env.COURSE_REQUEST_TO_EMAIL?.trim() || '',
  courseRequestSubject: process.env.COURSE_REQUEST_SUBJECT?.trim() || '【课程需求】新提交',
  sentenceFeedbackSubject: process.env.SENTENCE_FEEDBACK_SUBJECT?.trim() || '【句子反馈】新提交',
  cosSecretId: process.env.COS_SECRET_ID?.trim() || '',
  cosSecretKey: process.env.COS_SECRET_KEY?.trim() || '',
  cosBucket: process.env.COS_BUCKET?.trim() || '',
  cosRegion: process.env.COS_REGION?.trim() || '',
  cosPublicBaseUrl: process.env.COS_PUBLIC_BASE_URL?.trim().replace(/\/$/, '') || '',
  edgeTtsPythonBin: process.env.EDGE_TTS_PYTHON_BIN?.trim() || 'python3',
  edgeTtsDefaultUsVoice: process.env.EDGE_TTS_DEFAULT_US_VOICE?.trim() || 'en-US-JennyNeural',
  edgeTtsDefaultUkVoice: process.env.EDGE_TTS_DEFAULT_UK_VOICE?.trim() || 'en-GB-SoniaNeural',
  ttsProviderEndpoints: process.env.TTS_PROVIDER_ENDPOINTS?.trim() || '',
  authSmsTestCode: process.env.AUTH_SMS_TEST_CODE?.trim() || '123456',
  authSmsProvider: process.env.AUTH_SMS_PROVIDER?.trim().toLowerCase() || 'tencent',
  authSmsAllowTestFallback:
    process.env.AUTH_SMS_ALLOW_TEST_FALLBACK === undefined
      ? true
      : process.env.AUTH_SMS_ALLOW_TEST_FALLBACK === 'true',
  tencentSmsSecretId: process.env.TENCENT_SMS_SECRET_ID?.trim() || '',
  tencentSmsSecretKey: process.env.TENCENT_SMS_SECRET_KEY?.trim() || '',
  tencentSmsSdkAppId: process.env.TENCENT_SMS_SDK_APP_ID?.trim() || '',
  tencentSmsSignName: process.env.TENCENT_SMS_SIGN_NAME?.trim() || '',
  tencentSmsTemplateIdLogin: process.env.TENCENT_SMS_TEMPLATE_ID_LOGIN?.trim() || '',
  tencentSmsRegion: process.env.TENCENT_SMS_REGION?.trim() || 'ap-guangzhou',
  tencentTtsVoices: process.env.TENCENT_TTS_VOICES?.trim() || '',
  phoneEncryptionSecret:
    process.env.PHONE_ENCRYPTION_SECRET?.trim() || process.env.AUTH_PHONE_SECRET?.trim() || 'english-phone-secret-dev',
  sentryDsn: process.env.SENTRY_DSN?.trim() || '',
  sentryEnvironment: process.env.SENTRY_ENVIRONMENT?.trim() || '',
  appRelease: process.env.APP_RELEASE?.trim() || '',
  adminPhones: parsedAdminPhones.length ? parsedAdminPhones : ['17600000000'],
  freeDailyQuotaSeconds: Number(process.env.FREE_DAILY_QUOTA_SECONDS || 1800),
  chapterSecureModeEnabled: process.env.CHAPTER_SECURE_MODE_ENABLED === 'true',
  chapterSecureVersioningEnabled: process.env.CHAPTER_SECURE_VERSIONING_ENABLED === 'true',
  chapterSecureForceFallback: process.env.CHAPTER_SECURE_FORCE_FALLBACK === 'true',
  chapterSecureKek: process.env.CHAPTER_SECURE_KEK?.trim() || '',
  chapterSecureTicketTtlSeconds: Number(process.env.CHAPTER_SECURE_TICKET_TTL_SECONDS || 300),
  chapterSecureSessionRateLimit: Number(process.env.CHAPTER_SECURE_SESSION_RATE_LIMIT || 30),
  redisUrl: process.env.REDIS_URL?.trim() || '',
  redisSessionPrefix: process.env.REDIS_SESSION_PREFIX?.trim() || 'sess:',
  redisActiveSessionPrefix: process.env.REDIS_ACTIVE_SESSION_PREFIX?.trim() || 'auth:active:',
  redisSessionTtlSeconds: Number(process.env.REDIS_SESSION_TTL_SECONDS || 1800),
  abnormalGuardEnabled:
    process.env.ABNORMAL_GUARD_ENABLED === undefined ? true : process.env.ABNORMAL_GUARD_ENABLED === 'true',
  abnormalGuardScoreThreshold: Number(process.env.ABNORMAL_GUARD_SCORE_THRESHOLD || 3),
  abnormalGuardConfirmMs: Number(process.env.ABNORMAL_GUARD_CONFIRM_MS || 2000),
  abnormalGuardRedirectSeconds: Number(process.env.ABNORMAL_GUARD_REDIRECT_SECONDS || 5),
};
