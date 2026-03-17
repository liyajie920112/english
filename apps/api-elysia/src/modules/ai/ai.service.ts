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
  posTag?:
    | 'noun'
    | 'verb'
    | 'adjective'
    | 'adverb'
    | 'pronoun'
    | 'preposition'
    | 'article'
    | 'modal'
    | 'conjunction'
    | 'interjection'
    | 'phrase'
    | 'person_name';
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
  private normalizePosTag(value: unknown): WordMetaItem['posTag'] {
    const raw = String(value || '').trim();
    if (
      raw === 'noun' ||
      raw === 'verb' ||
      raw === 'adjective' ||
      raw === 'adverb' ||
      raw === 'pronoun' ||
      raw === 'preposition' ||
      raw === 'article' ||
      raw === 'modal' ||
      raw === 'conjunction' ||
      raw === 'interjection' ||
      raw === 'phrase' ||
      raw === 'person_name'
    ) {
      return raw;
    }
    return undefined;
  }

  private sanitizePracticeUnitMeaning(value: unknown) {
    const raw = String(value || '').trim();
    if (!raw) return undefined;

    const normalized = raw.replace(/\s+/g, '');
    const labelLikePattern =
      /^(问候|自我介绍|寒暄|礼貌|时间|地点|情绪|称呼|告别|介绍|数字|颜色|家庭|学校|职业|购物|点餐|出行|日常)(语块|短语|表达|句型|结构|模式)$|^(问候语|自我介绍|寒暄|礼貌表达|时间表达|地点表达|情绪表达)$/;

    if (labelLikePattern.test(normalized)) {
      return undefined;
    }

    return raw;
  }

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

      const posTag = this.normalizePosTag(row.posTag);
      return {
        word,
        usPhonetic: String(row.usPhonetic || '').trim() || undefined,
        ukPhonetic: String(row.ukPhonetic || '').trim() || undefined,
        pos: String(row.pos || '').trim() || (posTag === 'person_name' ? '人名' : undefined),
        posTag,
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
      const sanitizedMeaning = this.sanitizePracticeUnitMeaning(metaSource?.meaning);
      const meta: Record<string, unknown> = {
        ...(fallbackChineseText ? { chineseText: fallbackChineseText } : {}),
        ...(metaSource || {}),
        ...(sanitizedMeaning ? { meaning: sanitizedMeaning } : {}),
      };

      if (!sanitizedMeaning) {
        delete meta.meaning;
      }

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
      'JSON结构为: {"chineseText":"","wordMeta":[{"word":"","usPhonetic":"","ukPhonetic":"","pos":"","posTag":"","meaning":""}],"practiceUnits":[{"type":"sentence|chunk|combo_chunk|phrase_word","text":"","answerText":"","meta":{"meaning":""}}]}',
      '要求:',
      '0) 必须返回合法JSON对象，且包含chineseText和wordMeta字段。',
      '1) word必须与句子分词一致，不包含标点。',
      '2) usPhonetic和ukPhonetic要根据当前单词在句子中的读法给出，不确定可留空字符串。',
      '3) pos用中文简短词性，如 名词/动词/形容词/副词/代词/介词/冠词/情态动词/人名。',
      '4) posTag必须输出英文枚举，只允许这些值：noun, verb, adjective, adverb, pronoun, preposition, article, modal, conjunction, interjection, phrase, person_name。',
      '5) 如果该词是人名，pos 必须写“人名”，posTag 必须写 person_name。',
      '6) meaning给中文词义，简短准确。',
      '7) chineseText必须是整句中文释义。',
      '8) practiceUnits必须包含 sentence 类型，且其 text 和 answerText 都是原句。',
      '9) chunk 表示常见语块，combo_chunk 表示更大的组合语块，phrase_word 表示短语或单词。',
      '10) practiceUnits 的 meta.meaning 必须是该练习单元文本本身的中文含义、直译或自然意译，可为空字符串。',
      '11) 严禁输出“问候语块”“自我介绍语块”“时间表达”“礼貌表达”等分类标签式提示。',
      '12) 输出必须是JSON对象，不要markdown代码块。',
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
    const sentence = await prisma.sentence.findFirst({
      where: {
        id: sentenceId,
        deletedAt: null,
        chapter: {
          deletedAt: null,
          course: {
            deletedAt: null,
          },
        },
      },
    });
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
