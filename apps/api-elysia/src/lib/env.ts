import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from 'dotenv';

const envPath = resolve(process.cwd(), '.env');

if (existsSync(envPath)) {
  config({ path: envPath, override: false });
}

export const env = {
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
  cosSecretId: process.env.COS_SECRET_ID?.trim() || '',
  cosSecretKey: process.env.COS_SECRET_KEY?.trim() || '',
  cosBucket: process.env.COS_BUCKET?.trim() || '',
  cosRegion: process.env.COS_REGION?.trim() || '',
  cosPublicBaseUrl: process.env.COS_PUBLIC_BASE_URL?.trim().replace(/\/$/, '') || '',
  edgeTtsPythonBin: process.env.EDGE_TTS_PYTHON_BIN?.trim() || 'python3',
  edgeTtsDefaultUsVoice: process.env.EDGE_TTS_DEFAULT_US_VOICE?.trim() || 'en-US-JennyNeural',
  edgeTtsDefaultUkVoice: process.env.EDGE_TTS_DEFAULT_UK_VOICE?.trim() || 'en-GB-SoniaNeural',
  sentryDsn: process.env.SENTRY_DSN?.trim() || '',
  sentryEnvironment: process.env.SENTRY_ENVIRONMENT?.trim() || '',
  appRelease: process.env.APP_RELEASE?.trim() || '',
  adminEmails:
    process.env.ADMIN_EMAILS?.split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean) || ['admin@example.com'],
};
