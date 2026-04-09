import { randomUUID } from 'node:crypto';
import {
  SPACY_ENT_TYPE_NAME_MAP,
  SPACY_POS_NAME_MAP,
  SPACY_TAG_NAME_MAP,
  learningUnitSchema,
  z,
} from '@english/schemas';
import type { Prisma } from '@prisma/client';
import OpenAI from 'openai';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { StorageService } from '../storage/storage.service';

type SpacyPosCode = keyof typeof SPACY_POS_NAME_MAP;
type SpacyTagCode = keyof typeof SPACY_TAG_NAME_MAP;
type SpacyEntTypeCode = keyof typeof SPACY_ENT_TYPE_NAME_MAP;

export interface WordMetaItem {
  word: string;
  meaning?: string;
  pos?: SpacyPosCode;
  posName?: string;
  tag?: SpacyTagCode;
  tagName?: string;
  entType?: SpacyEntTypeCode;
  entTypeName?: string;
  usPhonetic?: string;
  ukPhonetic?: string;
}

export interface SentenceAiResult {
  chineseText: string;
  analysis?: string;
  wordMeta: WordMetaItem[];
  learningUnits: SentenceLearningUnit[];
  notice?: string;
  pipeline?: 'spacy_plus_ai' | 'fallback_ai_only';
}

interface SentenceLearningUnit {
  id: string;
  stage: 'word' | 'phrase' | 'sentence';
  text: string;
  chineseText?: string;
  usPhonetic?: string;
  ukPhonetic?: string;
  order: number;
  source?: string;
  role?: string;
}

interface SpacyToken {
  text: string;
  ws?: string;
  pos?: SpacyPosCode;
  tag?: SpacyTagCode;
  dep?: string;
  entType?: SpacyEntTypeCode;
  isPunct: boolean;
  headIndex?: number;
}

interface SpacySpan {
  start: number;
  end: number;
  role: string;
}

export const generateWordMetaBodySchema = z.object({
  englishText: z
    .string()
    .trim()
    .min(1, { message: '英文句子不能为空' })
    .max(500),
});

export const generateBySentenceBodySchema = z.object({
  save: z.boolean().optional(),
});

export const generateCourseCoverBodySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, { message: '课程标题不能为空' })
    .max(120, { message: '课程标题不能超过120个字符' }),
  categoryName: z.string().trim().max(80, { message: '分类名称不能超过80个字符' }).optional(),
  description: z.string().trim().max(500, { message: '课程描述不能超过500个字符' }).optional(),
  prompt: z.string().trim().max(1200, { message: '提示词不能超过1200个字符' }).optional(),
  size: z
    .string()
    .trim()
    .regex(/^\d{3,4}x\d{3,4}$/i, { message: '图片尺寸格式必须为 宽x高，例如 1024x1024' })
    .optional(),
  quality: z.enum(['standard', 'hd']).optional(),
  watermarkEnabled: z.boolean().optional(),
  persistToStorage: z.boolean().optional(),
});

interface BigModelImageGenerationResponse {
  created?: number;
  data?: Array<{ url?: string }>;
}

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function trimString(value: unknown) {
  return String(value || '').trim();
}

function normalizeApostropheVariants(value: string) {
  return value.replace(/[’‘]/g, "'");
}

function normalizeSurfaceText(value: string) {
  return value
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/\s+([’'](?:s|re|ve|ll|d|m)\b)/gi, '$1')
    .replace(/\s+(n[’']t\b)/gi, '$1')
    .trim();
}

export class AiService {
  private readonly storageService = new StorageService();

  private normalizeLearningUnitTextKey(value: string) {
    const normalized = normalizeSurfaceText(normalizeApostropheVariants(value))
      .toLowerCase()
      .trim();

    return normalized
      .split(/\s+/)
      .map((chunk) => chunk.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''))
      .filter(Boolean)
      .join(' ');
  }

  private isCliticToken(tokenText: string) {
    const normalized = normalizeApostropheVariants(tokenText).toLowerCase();
    return normalized === "'s"
      || normalized === "'re"
      || normalized === "'ve"
      || normalized === "'ll"
      || normalized === "'d"
      || normalized === "'m"
      || normalized === "n't";
  }

  private normalizePosCode(value: unknown): SpacyPosCode | undefined {
    const raw = trimString(value) as SpacyPosCode;
    return raw in SPACY_POS_NAME_MAP ? raw : undefined;
  }

  private normalizeTagCode(value: unknown): SpacyTagCode | undefined {
    const raw = trimString(value) as SpacyTagCode;
    return raw in SPACY_TAG_NAME_MAP ? raw : undefined;
  }

  private normalizeEntTypeCode(value: unknown): SpacyEntTypeCode | undefined {
    const raw = trimString(value) as SpacyEntTypeCode;
    return raw in SPACY_ENT_TYPE_NAME_MAP ? raw : undefined;
  }

  private normalizeWordMeta(parsed: unknown): WordMetaItem[] {
    if (!Array.isArray(parsed)) {
      throw new HttpError(502, 'AI返回格式错误，wordMeta必须为数组');
    }

    const normalizedRows: WordMetaItem[] = [];

    for (const [index, item] of parsed.entries()) {
      if (!item || typeof item !== 'object') {
        throw new HttpError(502, `AI返回第${index + 1}项格式错误`);
      }

      const row = item as Record<string, unknown>;
      const word = trimString(row.word);
      if (!word) continue;

      const legacyPosTag = trimString(row.posTag);
      const pos = this.normalizePosCode(row.pos);
      const tag = this.normalizeTagCode(row.tag);
      const entType =
        this.normalizeEntTypeCode(row.entType) ||
        (legacyPosTag === 'person_name' ? 'PERSON' : undefined);

      normalizedRows.push({
        word,
        meaning: trimString(row.meaning) || undefined,
        pos,
        posName: trimString(row.posName) || (pos ? SPACY_POS_NAME_MAP[pos] : undefined),
        tag,
        tagName: trimString(row.tagName) || (tag ? SPACY_TAG_NAME_MAP[tag] : undefined),
        entType,
        entTypeName:
          trimString(row.entTypeName) ||
          (entType ? SPACY_ENT_TYPE_NAME_MAP[entType] : undefined),
        usPhonetic: trimString(row.usPhonetic) || undefined,
        ukPhonetic: trimString(row.ukPhonetic) || undefined,
      } satisfies WordMetaItem);
    }

    const mergedRows: WordMetaItem[] = [];
    for (const item of normalizedRows) {
      const normalizedWord = normalizeApostropheVariants(item.word).toLowerCase();
      if (this.isCliticToken(normalizedWord) && mergedRows.length > 0) {
        const prev = mergedRows[mergedRows.length - 1];
        prev.word = `${prev.word}${item.word}`;
        prev.meaning = prev.meaning || item.meaning;
        prev.usPhonetic = prev.usPhonetic || item.usPhonetic;
        prev.ukPhonetic = prev.ukPhonetic || item.ukPhonetic;
        if (!prev.entType && item.entType) {
          prev.entType = item.entType;
          prev.entTypeName = prev.entTypeName || item.entTypeName || SPACY_ENT_TYPE_NAME_MAP[item.entType];
        }
        continue;
      }

      mergedRows.push({ ...item });
    }

    const deduped = new Map<string, WordMetaItem>();
    for (const item of mergedRows) {
      const normalizedKey = normalizeApostropheVariants(item.word).toLowerCase();
      if (!normalizedKey || deduped.has(normalizedKey)) continue;
      deduped.set(normalizedKey, item);
    }

    return Array.from(deduped.values());
  }

  private normalizeLearningUnits(
    parsed: unknown,
    fallbackChineseText: string,
    fallbackSentenceText: string,
  ): SentenceLearningUnit[] {
    const sentenceFallback: SentenceLearningUnit = {
      id: 'sentence-0',
      stage: 'sentence',
      text: fallbackSentenceText.trim(),
      chineseText: fallbackChineseText || undefined,
      order: 0,
      source: 'sentence',
    };

    if (!Array.isArray(parsed)) {
      return sentenceFallback.text ? [sentenceFallback] : [];
    }

    const normalizedUnits = parsed
      .map((item, index) =>
        learningUnitSchema.safeParse({
          ...(item as Record<string, unknown>),
          id: String((item as Record<string, unknown>)?.id || `unit-${index}`),
          order: Number((item as Record<string, unknown>)?.order ?? index + 1),
        }),
      )
      .filter((result) => result.success)
      .map((result) => result.data as SentenceLearningUnit);

    const deduped = new Map<string, SentenceLearningUnit>();

    for (const item of normalizedUnits) {
      const key = this.normalizeLearningUnitTextKey(item.text);
      if (!key) continue;

      const existing = deduped.get(key);
      if (!existing) {
        deduped.set(key, item);
        continue;
      }

      if (existing.stage !== 'sentence' && item.stage === 'sentence') {
        deduped.set(key, item);
      }
    }

    const units = Array.from(deduped.values()).sort(
      (a, b) => a.order - b.order || a.stage.localeCompare(b.stage) || a.id.localeCompare(b.id),
    );

    const hasSentence = units.some((item) => item.stage === 'sentence');
    const withSentence = hasSentence
      ? units
      : sentenceFallback.text
        ? [...units, sentenceFallback]
        : units;

    const nonSentenceUnits = withSentence
      .filter((item) => item.stage !== 'sentence')
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const finalSentenceUnit =
      withSentence
        .filter((item) => item.stage === 'sentence')
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
        .at(-1) || sentenceFallback;

    return [...nonSentenceUnits, finalSentenceUnit].map((item, index) => ({
      ...item,
      order: index + 1,
      id: `u${index + 1}`,
    }));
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
        analysis: undefined,
        wordMeta: this.normalizeWordMeta(parsed),
        learningUnits: this.normalizeLearningUnits([], '', sourceEnglishText),
      };
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new HttpError(502, 'AI返回格式错误，预期为对象');
    }

    const row = parsed as Record<string, unknown>;
    return {
      chineseText: trimString(row.chineseText),
      analysis: trimString(row.analysis) || undefined,
      wordMeta: this.normalizeWordMeta(row.wordMeta),
      learningUnits: this.normalizeLearningUnits(
        row.learningUnits,
        trimString(row.chineseText),
        sourceEnglishText,
      ),
    };
  }

  private createLegacySystemPrompt() {
    return [
      '你是英语教学内容结构化助手。',
      '任务：根据输入的英文句子，生成适合英语学习系统使用的 JSON 数据。',
      '只能返回 JSON 对象，不要返回 markdown 和解释。',
      'JSON 结构固定为：{"chineseText":"","analysis":"","wordMeta":[{"word":"","meaning":"","pos":"","posName":"","tag":"","tagName":"","entType":"","entTypeName":"","usPhonetic":"","ukPhonetic":""}],"learningUnits":[{"id":"","stage":"word|phrase|sentence","text":"","chineseText":"","usPhonetic":"","ukPhonetic":"","order":0}]}。',
      '要求：',
      '1) learningUnits 的最后一项必须是 sentence，且 text 等于原句。',
      '2) learningUnits 按 order 递增。',
      '3) wordMeta.word 只保留真实单词。',
      '4) 输出中不要重复学习单元。',
      '5) pos/tag/entType 需使用标准英文代码；对应中文名放在 posName/tagName/entTypeName。',
      "6) learningUnits.text 必须保留表层缩写，不可用 lemma 展开；附着词 ['s,'re,'ve,'ll,'d,'m,n't]（含弯引号）需与前词无空格拼接；并遵循 ca+n't=can't, wo+n't=won't, sha+n't=shan't。",
      "7) wordMeta.word 也必须保留表层缩写，不可拆成 Let 和 's 这类分裂形式。",
    ].join('\n');
  }

  private createLegacyUserPrompt(text: string) {
    return `请根据下面这句英文生成完整 JSON：\n\n英文句子：${text}`;
  }

  private createSpacyEnrichSystemPrompt() {
    return [
      '你是英语教学数据补全助手。',
      '你会收到已固定骨架的 JSON（wordMeta 和 learningUnits 的 word/text/stage/order/id 已确定）。',
      '只允许补全以下字段：',
      '1) 顶层：chineseText, analysis',
      '2) wordMeta：meaning, usPhonetic, ukPhonetic',
      '3) learningUnits：chineseText, usPhonetic, ukPhonetic',
      '严禁改动 wordMeta.word 与 learningUnits.id/stage/text/order。',
      "learningUnits.text 里的缩写必须保持表层写法（如 Let's/can't/I'm），禁止改写成 lemma 展开。",
      "wordMeta.word 也必须保持表层缩写（如 Let's/can't），不要拆成 Let + 's。",
      '必须仅返回 JSON 对象，不要 markdown。',
    ].join('\n');
  }

  private createSpacyEnrichUserPrompt(text: string, skeleton: SentenceAiResult) {
    return [
      '英文句子：',
      text,
      '',
      '请在不改变骨架字段的前提下补全缺失字段：',
      JSON.stringify(
        {
          chineseText: skeleton.chineseText,
          analysis: skeleton.analysis,
          wordMeta: skeleton.wordMeta,
          learningUnits: skeleton.learningUnits,
        },
        null,
        2,
      ),
    ].join('\n');
  }

  private async requestModelJson(systemPrompt: string, userPrompt: string) {
    let content = '';

    try {
      const completion = await getClient().chat.completions.create({
        model: env.openaiModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        thinking: { type: 'disabled' },
        frequency_penalty: 0,
        max_tokens: 4096,
        presence_penalty: 0,
        response_format: { type: 'json_object' },
        temperature: 1,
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

    return content;
  }

  private async generateLegacyWordMeta(englishText: string): Promise<SentenceAiResult> {
    const content = await this.requestModelJson(
      this.createLegacySystemPrompt(),
      this.createLegacyUserPrompt(englishText),
    );

    return this.parseAiResult(content, englishText);
  }

  private buildCourseCoverPrompt(input: {
    title: string;
    categoryName?: string;
    description?: string;
    prompt?: string;
  }) {
    if (input.prompt?.trim()) return input.prompt.trim();

    const category = input.categoryName?.trim();
    const description = input.description?.trim();

    return [
      '请为英语学习课程生成一张封面插画。',
      `课程标题：${input.title.trim()}`,
      category ? `课程分类：${category}` : '',
      description ? `课程描述：${description}` : '',
      '风格要求：清爽、现代、教育感，构图简洁，主体突出，适合作为课程封面。',
      '画面中不出现品牌Logo、二维码、低质量文字水印。',
    ]
      .filter(Boolean)
      .join('\n');
  }

  private extensionByContentType(contentType: string) {
    const lower = contentType.toLowerCase();
    if (lower.includes('image/png')) return '.png';
    if (lower.includes('image/webp')) return '.webp';
    if (lower.includes('image/jpeg') || lower.includes('image/jpg')) return '.jpg';
    return '.png';
  }

  private async persistGeneratedCoverToCos(imageUrl: string) {
    const response = await fetch(imageUrl);
    if (!response.ok) {
      throw new HttpError(502, `下载生成封面失败: ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (!buffer.length) {
      throw new HttpError(502, '下载生成封面失败: 文件内容为空');
    }

    const contentType = response.headers.get('content-type') || 'image/png';
    const datePrefix = new Date().toISOString().slice(0, 10).replace(/-/g, '/');
    const key = `course-covers/ai-generated/${datePrefix}/${randomUUID()}${this.extensionByContentType(contentType)}`;

    await this.storageService.putObject(key, buffer, contentType);
    const url = await this.storageService.getSignedObjectUrl(key);

    return { key, url, contentType, size: buffer.length };
  }

  private extractTokenArray(payload: unknown): unknown[] {
    if (!isRecord(payload)) return [];
    const direct = payload.tokens;
    if (Array.isArray(direct)) return direct;
    if (isRecord(payload.doc) && Array.isArray(payload.doc.tokens)) return payload.doc.tokens;
    if (isRecord(payload.data) && Array.isArray(payload.data.tokens)) return payload.data.tokens;
    if (isRecord(payload.spacy) && Array.isArray(payload.spacy.tokens)) return payload.spacy.tokens;
    return [];
  }

  private extractNounChunkArray(payload: unknown): unknown[] {
    if (!isRecord(payload)) return [];
    const direct = payload.noun_chunks;
    if (Array.isArray(direct)) return direct;
    if (isRecord(payload.doc) && Array.isArray(payload.doc.noun_chunks)) return payload.doc.noun_chunks;
    if (isRecord(payload.data) && Array.isArray(payload.data.noun_chunks)) return payload.data.noun_chunks;
    if (isRecord(payload.spacy) && Array.isArray(payload.spacy.noun_chunks)) return payload.spacy.noun_chunks;
    return [];
  }

  private parseSpacyTokens(payload: unknown): SpacyToken[] {
    const rawTokens = this.extractTokenArray(payload);
    const tokens: SpacyToken[] = [];

    for (const item of rawTokens) {
      if (!isRecord(item)) continue;
      const text = trimString(item.text || item.token || item.orth || item.value);
      if (!text) continue;

      const pos = this.normalizePosCode(item.pos || item.pos_);
      const tag = this.normalizeTagCode(item.tag || item.tag_);
      const entType = this.normalizeEntTypeCode(item.ent_type || item.entType || item.ent_type_);

      const rawHead = item.head_i ?? item.headIndex ?? item.head;
      const headIndex = Number.isInteger(rawHead) ? Number(rawHead) : undefined;

      const isPunct =
        Boolean(item.is_punct) ||
        pos === 'PUNCT' ||
        /^[.,!?;:'"()\[\]{}\-]+$/.test(text);

      tokens.push({
        text,
        ws: trimString(item.whitespace_ ?? item.ws ?? item.trailing_ws) || undefined,
        pos,
        tag,
        dep: trimString(item.dep || item.dep_) || undefined,
        entType,
        isPunct,
        headIndex,
      });
    }

    return tokens;
  }

  private parseNounChunkSpans(payload: unknown, tokenSize: number): SpacySpan[] {
    const spans: SpacySpan[] = [];
    for (const item of this.extractNounChunkArray(payload)) {
      if (!isRecord(item)) continue;
      const rawStart = item.start ?? item.start_token ?? item.startToken ?? item.token_start;
      const rawEnd = item.end ?? item.end_token ?? item.endToken ?? item.token_end;

      if (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd)) continue;
      const start = Number(rawStart);
      const endInclusive = Number(rawEnd) > Number(rawStart) ? Number(rawEnd) - 1 : Number(rawEnd);
      if (start < 0 || endInclusive < start || endInclusive >= tokenSize) continue;
      if (endInclusive - start + 1 < 2) continue;
      spans.push({ start, end: endInclusive, role: 'noun_chunk' });
    }
    return spans;
  }

  private buildMatcherSpans(tokens: SpacyToken[]): SpacySpan[] {
    const spans: SpacySpan[] = [];

    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];

      if (!token.isPunct && token.pos === 'ADP') {
        let j = i + 1;
        while (j < tokens.length && !tokens[j].isPunct && ['DET', 'ADJ', 'NUM', 'PART'].includes(tokens[j].pos || '')) {
          j += 1;
        }
        if (j < tokens.length && ['NOUN', 'PROPN', 'PRON'].includes(tokens[j].pos || '')) {
          let end = j;
          while (end + 1 < tokens.length && !tokens[end + 1].isPunct && ['NOUN', 'PROPN'].includes(tokens[end + 1].pos || '')) {
            end += 1;
          }
          spans.push({ start: i, end, role: 'prepositional_phrase' });
        }
      }

      if (!token.isPunct && (token.pos === 'VERB' || token.pos === 'AUX')) {
        let j = i + 1;
        while (j < tokens.length && !tokens[j].isPunct && ['PART', 'ADV', 'AUX'].includes(tokens[j].pos || '')) {
          j += 1;
        }
        while (j < tokens.length && !tokens[j].isPunct && ['DET', 'ADJ', 'NUM'].includes(tokens[j].pos || '')) {
          j += 1;
        }
        if (j < tokens.length && ['NOUN', 'PROPN', 'PRON'].includes(tokens[j].pos || '')) {
          let end = j;
          while (end + 1 < tokens.length && !tokens[end + 1].isPunct && ['NOUN', 'PROPN'].includes(tokens[end + 1].pos || '')) {
            end += 1;
          }
          spans.push({ start: i, end, role: 'verb_object_phrase' });
        }
      }
    }

    return spans;
  }

  private buildDependencySpans(tokens: SpacyToken[]): SpacySpan[] {
    const spans: SpacySpan[] = [];

    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (!token.dep || token.isPunct) continue;
      if (!['dobj', 'obj', 'pobj', 'attr'].includes(token.dep)) continue;
      if (!Number.isInteger(token.headIndex) || token.headIndex === undefined) continue;
      const headIndex = token.headIndex;
      if (headIndex < 0 || headIndex >= tokens.length || headIndex === i) continue;
      if (tokens[headIndex].isPunct) continue;

      const start = Math.min(headIndex, i);
      const end = Math.max(headIndex, i);
      if (end - start + 1 < 2) continue;

      spans.push({ start, end, role: `dependency_${token.dep}` });
    }

    return spans;
  }

  private selectCoverageSpans(tokens: SpacyToken[], candidates: SpacySpan[]) {
    const sorted = [...candidates]
      .filter((span) => span.start >= 0 && span.end < tokens.length && span.start <= span.end)
      .filter((span) => span.end - span.start + 1 >= 2)
      .sort((a, b) => {
        const lenDiff = b.end - b.start - (a.end - a.start);
        if (lenDiff !== 0) return lenDiff;
        return a.start - b.start;
      });

    const occupied = new Array(tokens.length).fill(false);
    const selected: SpacySpan[] = [];

    for (const span of sorted) {
      let overlap = false;
      for (let i = span.start; i <= span.end; i += 1) {
        if (occupied[i]) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      for (let i = span.start; i <= span.end; i += 1) occupied[i] = true;
      selected.push(span);
    }

    return selected.sort((a, b) => a.start - b.start || a.end - b.end);
  }

  private buildSpanText(tokens: SpacyToken[], start: number, end: number) {
    const parts: string[] = [];
    for (const token of tokens.slice(start, end + 1)) {
      const text = token.text;
      if (!text) continue;
      if (parts.length === 0) {
        parts.push(text);
        continue;
      }

      const shouldAttachToPrevious = token.isPunct || this.isCliticToken(text);
      if (shouldAttachToPrevious) {
        parts[parts.length - 1] = `${parts[parts.length - 1]}${text}`;
      } else {
        parts.push(text);
      }
    }

    return normalizeSurfaceText(parts.join(' '));
  }

  private mergeTrailingPunctuation(
    tokens: SpacyToken[],
    spans: Array<{ start: number; end: number; role?: string; stage?: 'word' | 'phrase' }>,
  ) {
    const merged: Array<{ start: number; end: number; role?: string; stage?: 'word' | 'phrase' }> = [];

    for (const span of spans) {
      const isOnlyPunctuationOrClitic = tokens
        .slice(span.start, span.end + 1)
        .every((token) => token.isPunct || this.isCliticToken(token.text));

      if (isOnlyPunctuationOrClitic && merged.length > 0) {
        merged[merged.length - 1].end = span.end;
        continue;
      }

      merged.push({ ...span });
    }

    return merged;
  }

  private buildFallbackWordCoverage(tokens: SpacyToken[]): SentenceLearningUnit[] {
    const raw: Array<{ start: number; end: number }> = tokens.map((_, index) => ({ start: index, end: index }));
    const merged = this.mergeTrailingPunctuation(tokens, raw);

    return merged
      .map((segment, index) => ({
        id: `tmp-${index}`,
        stage: 'word' as const,
        text: this.buildSpanText(tokens, segment.start, segment.end),
        order: index + 1,
        source: 'spacy_rule',
      }))
      .filter((item) => !!item.text);
  }

  private buildWordMetaFromSpacy(tokens: SpacyToken[]): WordMetaItem[] {
    const deduped = new Map<string, WordMetaItem>();
    const mergedRows: WordMetaItem[] = [];

    for (const token of tokens) {
      if (token.isPunct) continue;
      const word = trimString(token.text);
      if (!word) continue;

      if (this.isCliticToken(word) && mergedRows.length > 0) {
        const prev = mergedRows[mergedRows.length - 1];
        prev.word = `${prev.word}${word}`;
        if (!prev.entType && token.entType) {
          prev.entType = token.entType;
          prev.entTypeName = SPACY_ENT_TYPE_NAME_MAP[token.entType];
        }
        continue;
      }

      mergedRows.push({
        word,
        pos: token.pos,
        posName: token.pos ? SPACY_POS_NAME_MAP[token.pos] : undefined,
        tag: token.tag,
        tagName: token.tag ? SPACY_TAG_NAME_MAP[token.tag] : undefined,
        entType: token.entType,
        entTypeName: token.entType ? SPACY_ENT_TYPE_NAME_MAP[token.entType] : undefined,
      });
    }

    for (const item of mergedRows) {
      const key = normalizeApostropheVariants(item.word).toLowerCase();
      if (!key || deduped.has(key)) continue;
      deduped.set(key, item);
    }

    return Array.from(deduped.values());
  }

  private mergeEnrichment(
    base: SentenceAiResult,
    enriched: SentenceAiResult,
  ): SentenceAiResult {
    const wordMetaByKey = new Map(
      (enriched.wordMeta || []).map((item) => [item.word.trim().toLowerCase(), item]),
    );

    const mergedWordMeta = base.wordMeta.map((item) => {
      const matched = wordMetaByKey.get(item.word.trim().toLowerCase());
      if (!matched) return item;
      return {
        ...item,
        meaning: matched.meaning || item.meaning,
        usPhonetic: matched.usPhonetic || item.usPhonetic,
        ukPhonetic: matched.ukPhonetic || item.ukPhonetic,
      };
    });

    const unitById = new Map((enriched.learningUnits || []).map((item) => [item.id, item]));
    const unitByKey = new Map(
      (enriched.learningUnits || []).map((item) => [
        `${item.stage}:${this.normalizeLearningUnitTextKey(item.text)}`,
        item,
      ]),
    );

    const mergedLearningUnits = base.learningUnits.map((item) => {
      const byId = unitById.get(item.id);
      const byKey = unitByKey.get(`${item.stage}:${this.normalizeLearningUnitTextKey(item.text)}`);
      const matched = byId || byKey;
      if (!matched) return item;
      return {
        ...item,
        chineseText: matched.chineseText || item.chineseText,
        usPhonetic: matched.usPhonetic || item.usPhonetic,
        ukPhonetic: matched.ukPhonetic || item.ukPhonetic,
      };
    });

    return {
      chineseText: enriched.chineseText || base.chineseText,
      analysis: enriched.analysis || base.analysis,
      wordMeta: mergedWordMeta,
      learningUnits: mergedLearningUnits,
    };
  }

  private async callSpacyAnalyze(englishText: string) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.max(1000, env.spacyTimeoutMs || 10000));

    try {
      const response = await fetch(env.spacyAnalyzeUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({ text: englishText }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`spaCy服务请求失败: ${response.status}`);
      }

      return (await response.json()) as unknown;
    } finally {
      clearTimeout(timeout);
    }
  }

  private buildSpacyBaseResult(englishText: string, payload: unknown): SentenceAiResult {
    const tokens = this.parseSpacyTokens(payload);
    if (!tokens.length) {
      throw new Error('spaCy返回缺少tokens');
    }

    const wordMeta = this.buildWordMetaFromSpacy(tokens);

    const matcherSpans = this.buildMatcherSpans(tokens);
    const dependencySpans = this.buildDependencySpans(tokens);
    const nounChunkSpans = this.parseNounChunkSpans(payload, tokens.length);
    const candidates = [...nounChunkSpans, ...matcherSpans, ...dependencySpans];

    const selectedSpans = this.selectCoverageSpans(tokens, candidates);
    const spanByStart = new Map<number, SpacySpan>();
    selectedSpans.forEach((span) => spanByStart.set(span.start, span));

    const rawSegments: Array<{ start: number; end: number; role?: string; stage?: 'word' | 'phrase' }> = [];
    for (let i = 0; i < tokens.length; ) {
      const span = spanByStart.get(i);
      if (span) {
        rawSegments.push({ start: span.start, end: span.end, role: span.role, stage: 'phrase' });
        i = span.end + 1;
      } else {
        rawSegments.push({ start: i, end: i, stage: 'word' });
        i += 1;
      }
    }

    const segments = this.mergeTrailingPunctuation(tokens, rawSegments);
    const coverageUnits = segments
      .map((segment) => {
        const text = this.buildSpanText(tokens, segment.start, segment.end);
        if (!text) return null;
        const lexicalCount = tokens
          .slice(segment.start, segment.end + 1)
          .filter((token) => !token.isPunct).length;
        return {
          id: '',
          stage: segment.stage === 'phrase' && lexicalCount > 1 ? 'phrase' : 'word',
          text,
          order: 0,
          source: 'spacy_rule',
          role: segment.role,
        } as SentenceLearningUnit;
      })
      .filter((unit): unit is SentenceLearningUnit => !!unit);

    const coverageJoined = this.normalizeLearningUnitTextKey(
      coverageUnits.map((unit) => unit.text).join(' '),
    );
    const sentenceNormalized = this.normalizeLearningUnitTextKey(englishText);

    const fixedCoverage =
      coverageJoined === sentenceNormalized
        ? coverageUnits
        : this.buildFallbackWordCoverage(tokens);

    const finalUnits = [
      ...fixedCoverage,
      {
        id: '',
        stage: 'sentence',
        text: englishText.trim(),
        order: 0,
        source: 'sentence',
      } satisfies SentenceLearningUnit,
    ].map((unit, index) => ({
      ...unit,
      id: `u${index + 1}`,
      order: index + 1,
    }));

    return {
      chineseText: '',
      analysis: undefined,
      wordMeta,
      learningUnits: finalUnits,
    };
  }

  async generateWordMeta(englishText: string) {
    try {
      const spacyPayload = await this.callSpacyAnalyze(englishText);
      const baseResult = this.buildSpacyBaseResult(englishText, spacyPayload);

      const enrichedContent = await this.requestModelJson(
        this.createSpacyEnrichSystemPrompt(),
        this.createSpacyEnrichUserPrompt(englishText, baseResult),
      );
      const enrichedResult = this.parseAiResult(enrichedContent, englishText);
      const merged = this.mergeEnrichment(baseResult, enrichedResult);

      return {
        ...merged,
        pipeline: 'spacy_plus_ai' as const,
      };
    } catch (error) {
      const fallback = await this.generateLegacyWordMeta(englishText);
      const message = error instanceof Error ? error.message : 'unknown error';

      return {
        ...fallback,
        notice: `spaCy不可用，已降级到旧AI流程：${message}`,
        pipeline: 'fallback_ai_only' as const,
      };
    }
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
          analysis: aiResult.analysis,
          wordMeta: aiResult.wordMeta as unknown as Prisma.InputJsonValue,
          learningUnits: aiResult.learningUnits as unknown as Prisma.InputJsonValue,
          teachingNotes: {
            aiProvider: env.openaiModel,
            generatedAt: new Date().toISOString(),
            pipeline: aiResult.pipeline || 'spacy_plus_ai',
            ...(aiResult.notice ? { notice: aiResult.notice } : {}),
          } as unknown as Prisma.InputJsonValue,
        },
      });
    }

    return {
      sentenceId,
      saved: save,
      chineseText: aiResult.chineseText,
      analysis: aiResult.analysis,
      wordMeta: aiResult.wordMeta,
      learningUnits: aiResult.learningUnits,
      notice: aiResult.notice,
      pipeline: aiResult.pipeline,
    };
  }

  async generateCourseCover(input: z.infer<typeof generateCourseCoverBodySchema>) {
    if (!env.bigmodelApiKey) {
      throw new HttpError(400, 'BIGMODEL_API_KEY 未配置');
    }

    const prompt = this.buildCourseCoverPrompt(input);
    const response = await fetch(`${env.bigmodelBaseUrl}/images/generations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.bigmodelApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: env.bigmodelImageModel,
        prompt,
        size: input.size || '1024x1024',
        quality: input.quality || 'standard',
        watermark_enabled: input.watermarkEnabled ?? false,
        user_id: 'english-cover-gen',
      }),
      signal: AbortSignal.timeout(Math.max(5000, env.bigmodelTimeoutMs)),
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'unknown error';
      throw new HttpError(502, `课程封面生成请求失败: ${message}`);
    });

    const raw = (await response.json().catch(() => ({}))) as BigModelImageGenerationResponse & {
      error?: { message?: string };
    };

    if (!response.ok) {
      const message = raw?.error?.message || `HTTP ${response.status}`;
      throw new HttpError(502, `课程封面生成失败: ${message}`);
    }

    const imageUrl = raw?.data?.[0]?.url?.trim();
    if (!imageUrl) {
      throw new HttpError(502, '课程封面生成失败: 未返回图片地址');
    }

    const shouldPersist = input.persistToStorage ?? true;
    if (!shouldPersist) {
      return {
        model: 'Cogview-3-Flash',
        imageUrl,
        prompt,
        persisted: false,
      };
    }

    if (!this.storageService.isConfigured()) {
      return {
        model: 'Cogview-3-Flash',
        imageUrl,
        prompt,
        persisted: false,
        notice: 'COS 未配置，返回临时图片地址（有效期由服务商决定）',
      };
    }

    try {
      const stored = await this.persistGeneratedCoverToCos(imageUrl);
      return {
        model: 'Cogview-3-Flash',
        imageUrl,
        prompt,
        persisted: true,
        coverKey: stored.key,
        coverUrl: stored.url,
        contentType: stored.contentType,
        size: stored.size,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      return {
        model: 'Cogview-3-Flash',
        imageUrl,
        prompt,
        persisted: false,
        notice: `封面已生成，但上传 COS 失败：${message}`,
      };
    }
  }
}
