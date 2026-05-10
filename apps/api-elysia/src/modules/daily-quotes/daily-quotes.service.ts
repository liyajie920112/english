import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import OpenAI from 'openai';
import type {
  CreateDailyQuoteInput,
  DailyQuoteListQuery,
  DailyQuoteSource,
  DailyQuoteStatus,
  UpdateDailyQuoteInput,
} from '@english/schemas';

const SHANGHAI_TIMEZONE = 'Asia/Shanghai';

type DailyQuoteResult = {
  id: number;
  quoteDate: string;
  englishText: string;
  chineseText: string;
  author: string | null;
  source: DailyQuoteSource;
  status: DailyQuoteStatus;
  createdAt: string;
  updatedAt: string;
};

type AiQuotePayload = {
  englishText: string;
  chineseText: string;
  author?: string;
};

let client: OpenAI | null = null;

function getClient() {
  if (!env.openaiApiKey) {
    throw new HttpError(400, 'OPENAI_API_KEY未配置');
  }

  if (!client) {
    client = new OpenAI({
      apiKey: env.openaiApiKey,
      baseURL: env.openaiBaseUrl,
    });
  }

  return client;
}

function toIsoDateInShanghai(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SHANGHAI_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value || '1970';
  const month = parts.find((part) => part.type === 'month')?.value || '01';
  const day = parts.find((part) => part.type === 'day')?.value || '01';
  return `${year}-${month}-${day}`;
}

function addDays(isoDate: string, days: number) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const utc = Date.UTC(year, month - 1, day + days, 0, 0, 0, 0);
  return toIsoDateInShanghai(new Date(utc));
}

function shanghaiDateStartToUtc(isoDate: string) {
  return new Date(`${isoDate}T00:00:00+08:00`);
}

function normalizeOptional(value?: string | null) {
  const trimmed = String(value || '').trim();
  return trimmed || null;
}

function asDailyQuoteResult(row: {
  id: number;
  quoteDate: Date;
  englishText: string;
  chineseText: string;
  author: string | null;
  source: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}): DailyQuoteResult {
  return {
    id: row.id,
    quoteDate: toIsoDateInShanghai(row.quoteDate),
    englishText: row.englishText,
    chineseText: row.chineseText,
    author: row.author,
    source: row.source as DailyQuoteSource,
    status: row.status as DailyQuoteStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class DailyQuotesService {
  async findAll(query: DailyQuoteListQuery) {
    const where: {
      quoteDate?: { gte?: Date; lte?: Date };
    } = {};

    if (query.from || query.to) {
      where.quoteDate = {};
      if (query.from) {
        where.quoteDate.gte = shanghaiDateStartToUtc(query.from);
      }
      if (query.to) {
        const nextDay = addDays(query.to, 1);
        where.quoteDate.lte = new Date(`${nextDay}T00:00:00+08:00`);
      }
    }

    const rows = await prisma.dailyQuote.findMany({
      where,
      orderBy: { quoteDate: 'desc' },
    });
    return rows.map(asDailyQuoteResult);
  }

  async create(input: CreateDailyQuoteInput) {
    try {
      const row = await prisma.dailyQuote.create({
        data: {
          quoteDate: shanghaiDateStartToUtc(input.quoteDate),
          englishText: input.englishText.trim(),
          chineseText: input.chineseText.trim(),
          author: normalizeOptional(input.author),
          source: input.source || 'manual',
          status: input.status || 'active',
        },
      });
      return asDailyQuoteResult(row);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'P2002') {
        throw new HttpError(409, '该日期金句已存在');
      }
      throw error;
    }
  }

  async update(id: number, input: UpdateDailyQuoteInput) {
    const exists = await prisma.dailyQuote.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new HttpError(404, '金句不存在');

    try {
      const row = await prisma.dailyQuote.update({
        where: { id },
        data: {
          ...(input.quoteDate ? { quoteDate: shanghaiDateStartToUtc(input.quoteDate) } : {}),
          ...(input.englishText ? { englishText: input.englishText.trim() } : {}),
          ...(input.chineseText ? { chineseText: input.chineseText.trim() } : {}),
          ...(input.author !== undefined ? { author: normalizeOptional(input.author) } : {}),
          ...(input.source ? { source: input.source } : {}),
          ...(input.status ? { status: input.status } : {}),
        },
      });
      return asDailyQuoteResult(row);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'P2002') {
        throw new HttpError(409, '该日期金句已存在');
      }
      throw error;
    }
  }

  async bootstrapTodayAndTomorrow() {
    const today = toIsoDateInShanghai();
    const tomorrow = addDays(today, 1);
    const created: DailyQuoteResult[] = [];

    const todayRow = await this.ensureQuoteByDate(today);
    if (todayRow.createdNow) created.push(asDailyQuoteResult(todayRow.row));

    const tomorrowRow = await this.ensureQuoteByDate(tomorrow);
    if (tomorrowRow.createdNow) created.push(asDailyQuoteResult(tomorrowRow.row));

    return {
      today: asDailyQuoteResult(todayRow.row),
      tomorrow: asDailyQuoteResult(tomorrowRow.row),
      created,
    };
  }

  async findTodayWithAutoGenerate() {
    const today = toIsoDateInShanghai();
    const tomorrow = addDays(today, 1);

    const todayRow = await this.ensureQuoteByDate(today);
    await this.ensureQuoteByDate(tomorrow);

    if (todayRow.row.status !== 'active') {
      const fallback = await prisma.dailyQuote.findFirst({
        where: { status: 'active' },
        orderBy: { quoteDate: 'desc' },
      });
      if (fallback) return asDailyQuoteResult(fallback);
    }

    return asDailyQuoteResult(todayRow.row);
  }

  private async ensureQuoteByDate(isoDate: string) {
    const quoteDate = shanghaiDateStartToUtc(isoDate);
    const existing = await prisma.dailyQuote.findUnique({ where: { quoteDate } });
    if (existing) {
      return { row: existing, createdNow: false };
    }

    const aiPayload = await this.generateQuoteByAi(isoDate);
    try {
      const created = await prisma.dailyQuote.create({
        data: {
          quoteDate,
          englishText: aiPayload.englishText,
          chineseText: aiPayload.chineseText,
          author: normalizeOptional(aiPayload.author),
          source: 'ai',
          status: 'active',
        },
      });
      return { row: created, createdNow: true };
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'P2002') {
        const latest = await prisma.dailyQuote.findUnique({ where: { quoteDate } });
        if (latest) return { row: latest, createdNow: false };
      }
      throw error;
    }
  }

  private async generateQuoteByAi(date: string): Promise<AiQuotePayload> {
    const systemPrompt = [
      '你是英语学习产品的小鸟英语金句助手。',
      '请生成适合英语学习者的每日励志金句，内容积极、简洁、可记忆。',
      '必须输出 JSON 对象，字段固定为 englishText, chineseText, author。',
      'englishText 用英文，长度建议 6-24 个词；chineseText 为自然中文翻译；author 可为空字符串。',
      '不要输出任何额外字段或解释。',
    ].join('\n');
    const userPrompt = `请生成日期 ${date} 的每日金句。`;

    let content = '';
    try {
      const completion = await getClient().chat.completions.create({
        model: env.openaiModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        thinking: { type: 'disabled' },
        response_format: { type: 'json_object' },
        temperature: 0.8,
        top_p: 1,
        stream: false,
      } as any, {
        timeout: env.openaiTimeoutMs,
      } as any);

      content = completion.choices?.[0]?.message?.content?.trim() || '';
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      throw new HttpError(502, `生成每日金句失败: ${message}`);
    }

    if (!content) {
      throw new HttpError(502, '生成每日金句失败: 模型未返回内容');
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new HttpError(502, '生成每日金句失败: 返回格式错误');
    }

    const englishText = String(parsed.englishText || '').trim();
    const chineseText = String(parsed.chineseText || '').trim();
    const author = String(parsed.author || '').trim();
    if (!englishText || !chineseText) {
      throw new HttpError(502, '生成每日金句失败: 缺少英文或中文内容');
    }

    return {
      englishText,
      chineseText,
      author,
    };
  }
}

