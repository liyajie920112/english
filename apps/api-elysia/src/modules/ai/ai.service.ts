import { practiceUnitSchema, z } from '@english/schemas';
import type { Prisma } from '@prisma/client';
import OpenAI from 'openai';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export interface WordMetaItem {
  word: string;
  usPhonetic?: string;
  ukPhonetic?: string;
  pos?: string;
  meaning?: string;
}

export interface PracticeUnitItem {
  type: 'sentence' | 'chunk' | 'combo_chunk' | 'phrase_word';
  text: string;
  answerText: string;
  order: number;
  meta?: Record<string, unknown>;
}

export interface SentenceAiResult {
  chineseText: string;
  wordMeta: WordMetaItem[];
  practiceUnits: PracticeUnitItem[];
}

export const generateWordMetaBodySchema = z.object({
  englishText: z.string().trim().min(1, { message: '英文句子不能为空' }).max(500),
});

export const generateBySentenceBodySchema = z.object({
  save: z.boolean().optional(),
});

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

export class AiService {
  private normalizeWordMeta(parsed: unknown): WordMetaItem[] {
    if (!Array.isArray(parsed)) {
      throw new HttpError(502, 'AI返回格式错误，wordMeta必须为数组');
    }

    return parsed.map((item, index) => {
      if (!item || typeof item !== 'object') {
        throw new HttpError(502, `AI返回第${index + 1}项格式错误`);
      }

      const row = item as Record<string, unknown>;
      const word = String(row.word || '').trim();
      if (!word) {
        throw new HttpError(502, `AI返回第${index + 1}项缺少word`);
      }

      return {
        word,
        usPhonetic: String(row.usPhonetic || '').trim() || undefined,
        ukPhonetic: String(row.ukPhonetic || '').trim() || undefined,
        pos: String(row.pos || '').trim() || undefined,
        meaning: String(row.meaning || '').trim() || undefined,
      } satisfies WordMetaItem;
    });
  }

  private parseAiResult(content: string, sourceEnglishText: string): SentenceAiResult {
    const cleaned = content.trim();
    const unwrapped = cleaned
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(unwrapped);
    } catch {
      throw new HttpError(502, 'AI返回格式错误，无法解析JSON');
    }

    if (Array.isArray(parsed)) {
      return {
        chineseText: '',
        wordMeta: this.normalizeWordMeta(parsed),
        practiceUnits: [],
      };
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new HttpError(502, 'AI返回格式错误，预期为对象');
    }

    const row = parsed as Record<string, unknown>;
    return {
      chineseText: String(row.chineseText || '').trim(),
      wordMeta: this.normalizeWordMeta(row.wordMeta),
      practiceUnits: this.normalizePracticeUnits(
        row.practiceUnits,
        String(row.chineseText || '').trim(),
        row.wordMeta,
        sourceEnglishText,
      ),
    };
  }

  private normalizePracticeUnits(
    parsed: unknown,
    fallbackChineseText: string,
    wordMeta: unknown,
    fallbackSentenceText: string,
  ): PracticeUnitItem[] {
    const normalizedWordMeta = Array.isArray(wordMeta) ? this.normalizeWordMeta(wordMeta) : [];
    const sentenceFallback = {
      type: 'sentence' as const,
      text: fallbackSentenceText.trim(),
      answerText: fallbackSentenceText.trim(),
      order: 0,
      meta: {
        chineseText: fallbackChineseText || undefined,
        wordCount: normalizedWordMeta.length || undefined,
      },
    } satisfies PracticeUnitItem;

    if (!Array.isArray(parsed)) {
      return sentenceFallback.answerText ? [sentenceFallback] : [];
    }

    const normalizedUnits: PracticeUnitItem[] = [];
    parsed.forEach((item, index) => {
      const result = practiceUnitSchema.safeParse({
        ...(item as Record<string, unknown>),
        order: index,
      });
      if (!result.success) {
        return;
      }

      const value = result.data;
      const text = value.text.trim();
      const answerText = value.answerText.trim();
      if (!text || !answerText) {
        return;
      }

      const metaSource = value.meta && typeof value.meta === 'object' ? value.meta : undefined;
      const meta: Record<string, unknown> = {
        ...(fallbackChineseText ? { chineseText: fallbackChineseText } : {}),
        ...(metaSource || {}),
      };

      normalizedUnits.push({
        type: value.type,
        text,
        answerText,
        order: value.order,
        meta: Object.keys(meta).length ? meta : undefined,
      });
    });

    if (normalizedUnits.some((item) => item.type === 'sentence')) {
      return normalizedUnits;
    }

    return [
      sentenceFallback,
      ...normalizedUnits.map((item, index) => ({ ...item, order: index + 1 })),
    ].filter((item) => item.answerText.trim().length > 0);
  }

  private createPrompt(text: string) {
    return [
      '你是英语教学数据标注助手。',
      '请对输入英文句子生成中文释义与逐词标注，返回严格JSON对象，不要返回任何解释文本。',
      'JSON结构为: {"chineseText":"","wordMeta":[{"word":"","usPhonetic":"","ukPhonetic":"","pos":"","meaning":""}],"practiceUnits":[{"type":"sentence|chunk|combo_chunk|phrase_word","text":"","answerText":"","meta":{"meaning":""}}]}',
      '要求:',
      '0) 必须返回合法JSON对象，且包含chineseText和wordMeta字段。',
      '1) word必须与句子分词一致，不包含标点。',
      '2) usPhonetic和ukPhonetic要根据当前单词在句子中的读法给出，不确定可留空字符串。',
      '3) pos用中文简短词性，如 名词/动词/形容词/副词/代词/介词/冠词/情态动词。',
      '4) meaning给中文词义，简短准确。',
      '5) chineseText必须是整句中文释义。',
      '6) practiceUnits必须包含 sentence 类型，且其 text 和 answerText 都是原句。',
      '7) chunk 表示常见语块，combo_chunk 表示更大的组合语块，phrase_word 表示短语或单词。',
      '8) practiceUnits 的 meta.meaning 给该练习单元的中文提示，可为空字符串。',
      '9) 输出必须是JSON对象，不要markdown代码块。',
      `英文句子: ${text}`,
    ].join('\n');
  }

  async generateWordMeta(englishText: string) {
    let content = '';

    try {
      const completion = await getClient().chat.completions.create({
        model: env.openaiModel,
        messages: [
          { role: 'system', content: '你是严格输出JSON的NLP助手。' },
          { role: 'user', content: this.createPrompt(englishText) },
        ],
        frequency_penalty: 0,
        max_tokens: 4096,
        presence_penalty: 0,
        response_format: { type: 'json_object' },
        temperature: 1.3,
        top_p: 1,
        stream: false,
      } as any);

      content = completion.choices?.[0]?.message?.content?.trim() || '';
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      throw new HttpError(502, `OpenAI SDK请求失败: ${message}`);
    }

    if (!content) {
      throw new HttpError(502, '模型未返回内容');
    }

    return this.parseAiResult(content, englishText);
  }

  async generateWordMetaForSentence(sentenceId: number, save = true) {
    const sentence = await prisma.sentence.findUnique({ where: { id: sentenceId } });
    if (!sentence) {
      throw new HttpError(404, '句子不存在');
    }

    const aiResult = await this.generateWordMeta(sentence.englishText);

    if (save) {
      await prisma.sentence.update({
        where: { id: sentenceId },
        data: {
          chineseText: aiResult.chineseText || sentence.chineseText,
          wordMeta: aiResult.wordMeta as unknown as Prisma.InputJsonValue,
          practiceUnits: aiResult.practiceUnits as unknown as Prisma.InputJsonValue,
        },
      });
    }

    return {
      sentenceId,
      saved: save,
      chineseText: aiResult.chineseText,
      wordMeta: aiResult.wordMeta,
      practiceUnits: aiResult.practiceUnits,
    };
  }
}
