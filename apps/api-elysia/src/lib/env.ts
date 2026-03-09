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
};
