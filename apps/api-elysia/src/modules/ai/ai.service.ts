import { randomUUID } from 'node:crypto';
import {
  GRAMMAR_UNIT_ROLE_NAME_MAP,
  SPACY_ENT_TYPE_NAME_MAP,
  SPACY_POS_NAME_MAP,
  SPACY_TAG_NAME_MAP,
  TTS_VOICE_CODE_MAP,
  grammarUnitSchema,
  learningUnitSchema,
  z,
} from '@english/schemas';
import type { Prisma } from '@prisma/client';
import OpenAI from 'openai';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { isPublicId } from '../../lib/public-id';
import { prisma } from '../../lib/prisma';
import { StorageService } from '../storage/storage.service';
import { KokoroTtsService } from '../tts/kokoro-tts.service';
import { TencentTtsService } from '../tts/tencent-tts.service';
import { TtsService } from '../tts/tts.service';

const KOKORO_DEFAULT_LANG_CODE = 'a';
const KOKORO_DEFAULT_FORMAT = 'mp3';

type SpacyPosCode = keyof typeof SPACY_POS_NAME_MAP;
type SpacyTagCode = keyof typeof SPACY_TAG_NAME_MAP;
type SpacyEntTypeCode = keyof typeof SPACY_ENT_TYPE_NAME_MAP;
type GrammarUnitRole = keyof typeof GRAMMAR_UNIT_ROLE_NAME_MAP;

export interface WordMetaItem {
  word: string;
  meaning?: string;
  pos?: SpacyPosCode;
  tag?: SpacyTagCode;
  entType?: SpacyEntTypeCode;
  usPhonetic?: string;
  ukPhonetic?: string;
}

export interface SentenceAiResult {
  chineseText: string;
  analysis?: string;
  wordMeta: WordMetaItem[];
  learningUnits: SentenceLearningUnit[];
  grammarUnits: SentenceGrammarUnit[];
  notice?: string;
  pipeline?:
    | 'spacy_tokens + ai_phrases + ai_enrich'
    | 'spacy_tokens + fallback_spacy_phrases + ai_enrich'
    | 'fallback_ai_only';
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

interface SentenceGrammarUnit {
  id: string;
  role: GrammarUnitRole;
  text: string;
  chineseText?: string;
  explanation?: string;
  order: number;
}

interface BatchSplitPreviewUnit {
  en: string;
  type: 'WORD' | 'NP' | 'VP' | 'PP' | 'ADJP' | 'ADVP' | 'CLAUSE' | 'SENTENCE';
  typeName: string;
  zh?: string;
}

interface BatchSplitSpacyHints {
  leadPhrases: string[];
  phraseCandidates: string[];
  structuralPhrases: string[];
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

interface SpacyConstituentSpan extends SpacySpan {
  id: number;
  parentId: number | null;
  sentenceIndex: number;
  labels: string[];
  depth: number;
}

interface PhraseSpanCandidate {
  start: number;
  end: number;
  text: string;
  lexicalCount: number;
  role?: string;
}

interface ParseStringLeaf {
  tag: string;
  text: string;
}

interface ParseStringNode {
  label: string;
  children: ParseStringNode[];
  leaves: ParseStringLeaf[];
}

interface PreparedBatchContext {
  index: number;
  item: BatchGenerateWordMetaItem;
  englishText: string;
  existingWordMeta: WordMetaItem[];
  existingLearningUnits: SentenceLearningUnit[];
  existingGrammarUnits: SentenceGrammarUnit[];
  hasLockedLearningUnits: boolean;
  skeleton: SentenceAiResult;
}

interface RequestModelJsonOptions {
  timeoutMs?: number;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
}

type TtsProviderOption = {
  id: string;
  label: string;
  provider: 'edge' | 'kokoro' | 'tencent';
  baseUrl: string;
  langCode?: string;
  defaultVoice?: string;
};

export const generateWordMetaBodySchema = z.object({
  englishText: z
    .string()
    .trim()
    .min(1, { message: '英文句子不能为空' })
    .max(500),
});

export const regenerateWordMetaByWordBodySchema = z.object({
  word: z
    .string()
    .trim()
    .min(1, { message: '单词不能为空' })
    .max(120, { message: '单词长度不能超过120个字符' }),
});

export const prewarmChapterTtsBodySchema = z.object({
  chapterPublicId: z.string().trim().min(1, { message: 'chapterPublicId不能为空' }),
  includeLearningUnits: z.boolean().optional(),
  provider: z.enum(['edge', 'kokoro', 'tencent']).optional(),
  serviceBaseUrl: z.string().trim().url().max(300).optional(),
  voice: z.string().trim().max(120).optional(),
  selectedItems: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(120),
        text: z.string().trim().min(1).max(500),
      }),
    )
    .max(3000)
    .optional(),
});

const batchSplitSchemeSchema = z.enum(['meaning-group', 'skeleton-ladder']);
type BatchSplitScheme = z.infer<typeof batchSplitSchemeSchema>;

export const batchSplitLearningUnitsBodySchema = z.object({
  englishTexts: z
    .array(
      z
        .string()
        .trim()
        .min(1, { message: '英文句子不能为空' })
        .max(500),
    )
    .min(1, { message: '至少需要一条句子' })
    .max(200, { message: '一次最多拆分200条句子' }),
  scheme: batchSplitSchemeSchema.optional(),
});

export const ttsVoicesQuerySchema = z.object({
  provider: z.enum(['edge', 'kokoro', 'tencent']).optional(),
  serviceBaseUrl: z.string().trim().url().max(300).optional(),
});

const batchWordMetaWordRowSchema = z
  .object({
    word: z.string().trim().min(1, { message: 'word不能为空' }).max(120),
    meaning: z.string().trim().max(500).optional(),
    pos: z.string().trim().max(20).optional(),
    tag: z.string().trim().max(20).optional(),
    entType: z.string().trim().max(40).optional(),
    usPhonetic: z.string().trim().max(120).optional(),
    ukPhonetic: z.string().trim().max(120).optional(),
  })
  .strict();

const batchGrammarUnitRowSchema = grammarUnitSchema.partial({ id: true, order: true }).extend({
  id: z.string().trim().max(120).optional(),
  order: z.number().int().min(0).optional(),
});

const batchWordMetaItemSchema = z
  .object({
    key: z.string().trim().min(1, { message: 'key不能为空' }).max(120),
    englishText: z.string().trim().min(1, { message: '英文句子不能为空' }).max(500),
    chineseText: z.string().trim().max(500).optional(),
    analysis: z.string().trim().max(4000).optional(),
    wordMeta: z.array(batchWordMetaWordRowSchema).max(500).optional(),
    learningUnits: z.array(learningUnitSchema).max(500).optional(),
    grammarUnits: z.array(batchGrammarUnitRowSchema).max(200).optional(),
  })
  .strict();

export const batchGenerateWordMetaBodySchema = z.object({
  items: z
    .array(batchWordMetaItemSchema)
    .min(1, { message: '至少需要一条句子' })
    .max(50, { message: '一次最多补全50条句子' }),
});

type BatchGenerateWordMetaItem = z.infer<typeof batchWordMetaItemSchema>;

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
  coursePublicId: z.string().trim().optional(),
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
  private readonly ttsService = new TtsService();
  private readonly kokoroTtsService = new KokoroTtsService();
  private readonly tencentTtsService = new TencentTtsService();

  private parseTtsProviderEndpoints() {
    const fallback: TtsProviderOption[] = [
      { id: 'edge-default', label: 'Edge TTS（内置）', provider: 'edge' as const, baseUrl: '' },
      { id: 'kokoro-local', label: 'Kokoro Local', provider: 'kokoro' as const, baseUrl: 'http://127.0.0.1:8880' },
    ];
    if (this.tencentTtsService.listVoices().length) {
      fallback.push({
        id: 'tencent-cloud',
        label: '腾讯云语音合成',
        provider: 'tencent',
        baseUrl: '',
        defaultVoice: this.tencentTtsService.listVoices()[0]?.value,
      });
    }
    const raw = String(env.ttsProviderEndpoints || '').trim();
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
      if (!Array.isArray(parsed)) return fallback;
      const endpoints: TtsProviderOption[] = parsed
        .map((item, index) => {
          const rawProvider = trimString(item.provider);
          const provider: 'edge' | 'kokoro' | 'tencent' =
            rawProvider === 'kokoro' || rawProvider === 'tencent' ? rawProvider : 'edge';
          return {
          id: trimString(item.id) || `provider-${index + 1}`,
          label: trimString(item.label) || trimString(item.id) || `Provider ${index + 1}`,
          provider,
          baseUrl: trimString(item.baseUrl),
          langCode: trimString(item.langCode) || undefined,
          defaultVoice: trimString(item.defaultVoice) || undefined,
          };
        })
        .filter((item) => item.provider !== 'kokoro' || item.baseUrl);
      const hasTencent = endpoints.some((item) => item.provider === 'tencent');
      if (!hasTencent && this.tencentTtsService.listVoices().length) {
        endpoints.push(fallback.find((item) => item.provider === 'tencent')!);
      }
      return endpoints.length ? endpoints : fallback;
    } catch {
      return fallback;
    }
  }

  listTtsProviders() {
    const providers = this.parseTtsProviderEndpoints();
    const defaultProvider = providers.find((item) => item.provider === 'edge') || providers[0];
    return {
      providers,
      defaultProvider: defaultProvider
        ? {
          provider: defaultProvider.provider,
          serviceBaseUrl: defaultProvider.baseUrl || undefined,
        }
        : {
          provider: 'edge' as const,
          serviceBaseUrl: undefined,
        },
    };
  }

  async listTtsVoices(input: { provider?: 'edge' | 'kokoro' | 'tencent'; serviceBaseUrl?: string }) {
    const provider = input.provider || 'edge';
    if (provider === 'tencent') {
      const voices = this.tencentTtsService.listVoices();
      if (!voices.length) {
        throw new HttpError(400, '腾讯云 TTS 音色未配置');
      }
      return {
        provider,
        voices,
      };
    }
    if (provider === 'kokoro') {
      const serviceBaseUrl = trimString(input.serviceBaseUrl);
      const allowed = this.parseTtsProviderEndpoints()
        .filter((item) => item.provider === 'kokoro')
        .map((item) => item.baseUrl)
        .filter(Boolean);
      if (!serviceBaseUrl || !allowed.includes(serviceBaseUrl)) {
        throw new HttpError(400, 'TTS服务地址不在允许列表中');
      }
      const voices = await this.kokoroTtsService.listVoices(serviceBaseUrl);
      return {
        provider,
        serviceBaseUrl,
        voices: voices.map((voice) => ({ value: voice, label: voice })),
      };
    }

    const voices = Object.entries(TTS_VOICE_CODE_MAP).map(([value, label]) => ({ value, label }));
    return {
      provider: 'edge' as const,
      voices,
    };
  }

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

  private getDefaultTtsVoiceCode() {
    const byVoiceName = Object.entries(TTS_VOICE_CODE_MAP).find(([, name]) => name === env.edgeTtsDefaultUsVoice)?.[0];
    return byVoiceName || 'us_female';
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
        tag,
        entType,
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
      const textKey = this.normalizeLearningUnitTextKey(item.text);
      if (!textKey) continue;
      const key = item.source === 'question_frame' ? `${textKey}:question_frame` : textKey;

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

  private normalizeGrammarUnits(parsed: unknown): SentenceGrammarUnit[] {
    if (!Array.isArray(parsed)) return [];

    const normalized = parsed
      .map((item, index) =>
        grammarUnitSchema.safeParse({
          ...(item as Record<string, unknown>),
          id: String((item as Record<string, unknown>)?.id || `g${index + 1}`),
          order: Number((item as Record<string, unknown>)?.order ?? index + 1),
        }),
      )
      .filter((result) => result.success)
      .map((result) => result.data as SentenceGrammarUnit)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

    return this.trimOverlappingGrammarUnits(normalized)
      .map((item, index) => ({
        ...item,
        id: `g${index + 1}`,
        order: index + 1,
      }));
  }

  private trimOverlappingGrammarUnits(units: SentenceGrammarUnit[]) {
    return units.map((unit) => {
      if (!['object', 'predicative', 'complement'].includes(unit.role)) return unit;

      const modifierTexts = units
        .filter((candidate) => candidate.id !== unit.id)
        .filter((candidate) => ['adverbial', 'attributive', 'appositive'].includes(candidate.role))
        .filter((candidate) => this.normalizeLearningUnitTextKey(unit.text).includes(this.normalizeLearningUnitTextKey(candidate.text)))
        .map((candidate) => candidate.text);

      const trimmedText = this.removeModifierWordsFromPhrase(unit.text, modifierTexts);
      if (!trimmedText) return unit;

      return {
        ...unit,
        text: trimmedText,
      };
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
        analysis: undefined,
        wordMeta: this.normalizeWordMeta(parsed),
        learningUnits: this.normalizeLearningUnits([], '', sourceEnglishText),
        grammarUnits: [],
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
      grammarUnits: this.normalizeGrammarUnits(row.grammarUnits),
    };
  }

  private createLegacySystemPrompt() {
    return [
      '你是英语教学内容结构化助手。',
      '任务：根据输入的英文句子，生成适合英语学习系统使用的 JSON 数据。',
      '只能返回 JSON 对象，不要返回 markdown 和解释。',
      'JSON 结构固定为：{"chineseText":"","analysis":"","wordMeta":[{"word":"","meaning":"","pos":"","tag":"","entType":"","usPhonetic":"","ukPhonetic":""}],"learningUnits":[{"id":"","stage":"word|phrase|sentence","text":"","chineseText":"","usPhonetic":"","ukPhonetic":"","order":0}],"grammarUnits":[{"id":"","role":"","text":"","chineseText":"","explanation":"","order":0}]}。',
      '要求：',
      '1) learningUnits 的最后一项必须是 sentence，且 text 等于原句。',
      '2) learningUnits 按 order 递增。',
      '3) wordMeta.word 只保留真实单词。',
      '4) 输出中不要重复学习单元。',
      '5) pos/tag/entType 需使用标准英文代码；不要返回 posName/tagName/entTypeName。',
      "6) learningUnits.text 必须保留表层缩写，不可用 lemma 展开；附着词 ['s,'re,'ve,'ll,'d,'m,n't]（含弯引号）需与前词无空格拼接；并遵循 ca+n't=can't, wo+n't=won't, sha+n't=shan't。",
      "7) wordMeta.word 也必须保留表层缩写，不可拆成 Let 和 's 这类分裂形式。",
      `8) grammarUnits 用于语法结构展示；role 只能使用这些枚举：${Object.keys(GRAMMAR_UNIT_ROLE_NAME_MAP).join(', ')}；不要返回 roleName。`,
      '9) grammarUnits.text 必须是原句连续文本，按原句从左到右排序；explanation 简短说明该部分作用。',
      '10) grammarUnits 之间不要重复覆盖同一层语义；如果已经单独抽出时间/地点/方式等状语（adverbial），就不要再把它包进 object/predicative/complement 里。',
    ].join('\n');
  }

  private createLegacyUserPrompt(text: string) {
    return `请根据下面这句英文生成完整 JSON：\n\n英文句子：${text}`;
  }

  private createSpacyPhraseExtractSystemPrompt() {
    return [
      '你是英语短语抽取助手。',
      '任务：从输入英文句子中提取适合教学练习的固定搭配/短语。',
      '必须只返回 JSON 对象，不要 markdown，不要解释。',
      '返回格式固定为：{"phrases":[{"text":""}]}。',
      '规则：',
      '1) 只抽短语，不抽单词，不返回 sentence。',
      '2) 每个短语必须来自原句的连续文本，不能改写，不能引入原句不存在的词。',
      '3) 优先抽自然表达（固定搭配、动词短语、介词短语、常见搭配）。',
      '4) 避免碎片化输出，短语尽量完整可学。',
      '5) 不要返回重复短语。',
      "6) 缩写必须保留原句表层写法（如 Let's/can't）。",
    ].join('\n');
  }

  private createSpacyPhraseExtractUserPrompt(text: string, tokens: SpacyToken[]) {
    return [
      '英文句子：',
      text,
      '',
      'tokens（仅供定位和判断）：',
      JSON.stringify(
        tokens.map((token) => ({
          text: token.text,
          pos: token.pos,
          tag: token.tag,
          dep: token.dep,
          entType: token.entType,
          isPunct: token.isPunct,
        })),
        null,
        2,
      ),
      '',
      '请只返回短语数组 JSON。',
    ].join('\n');
  }

  private parsePhraseExtractionResult(content: string): string[] {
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
      throw new HttpError(502, 'AI短语抽取格式错误，无法解析JSON');
    }

    if (!isRecord(parsed) || !Array.isArray(parsed.phrases)) {
      throw new HttpError(502, 'AI短语抽取格式错误，phrases必须为数组');
    }

    const phrases: string[] = [];
    for (const item of parsed.phrases) {
      if (typeof item === 'string') {
        const text = trimString(item);
        if (text) phrases.push(text);
        continue;
      }

      if (!isRecord(item)) continue;
      const text = trimString(item.text);
      if (!text) continue;
      phrases.push(text);
    }

    return phrases;
  }

  private createSpacyEnrichSystemPrompt() {
    return [
      '你是英语教学数据补全助手。',
      '你会收到已固定骨架的 JSON（wordMeta 和 learningUnits 的 word/text/stage/order/id 已确定）。',
      '只允许补全以下字段：',
      '1) 顶层：chineseText, analysis',
      '2) wordMeta：meaning, usPhonetic, ukPhonetic',
      '3) learningUnits：chineseText, usPhonetic, ukPhonetic',
      '4) grammarUnits：role, text, chineseText, explanation, order',
      '严禁改动 wordMeta.word 与 learningUnits.id/stage/text/order。',
      '对 learningUnits 中每一项都必须给出 chineseText（不能留空）；其中 stage=word 的项尽量补全 usPhonetic 与 ukPhonetic。',
      'learningUnits 中仅允许 word + phrase + sentence 三种 stage。',
      `grammarUnits.role 只能使用这些枚举：${Object.keys(GRAMMAR_UNIT_ROLE_NAME_MAP).join(', ')}；不要返回 roleName。`,
      'grammarUnits.text 必须是原句连续文本，不可改写；按原句从左到右排序；explanation 要学生可读、简短。',
      '如果某段已经单独标为 adverbial/attributive/appositive，就不要再把这段文本包进 object/predicative/complement，避免重复覆盖。',
      '如果英文包含多个自然句，grammarUnits 必须逐句覆盖每一个自然句，不能只分析第一句。',
      '多句示例：That\'s right. They\'re my old toys. Do you have old things? 需要分别分析 That\'s right / They\'re my old toys / Do you have old things 这三句的结构。',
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
          grammarUnits: skeleton.grammarUnits,
        },
        null,
        2,
      ),
    ].join('\n');
  }

  private createSpacyBatchEnrichSystemPrompt() {
    return [
      '你是英语教学数据批量补全助手。',
      '你会收到多条句子的固定骨架（每条含 key、englishText、wordMeta、grammarUnits）。',
      '只允许补全以下字段：',
      '1) 顶层：chineseText, analysis',
      '2) wordMeta：meaning, usPhonetic, ukPhonetic',
      '3) grammarUnits：role, text, chineseText, explanation, order',
      '严禁改动 wordMeta.word/pos/tag/entType。',
      `grammarUnits.role 只能使用这些枚举：${Object.keys(GRAMMAR_UNIT_ROLE_NAME_MAP).join(', ')}；不要返回 roleName。`,
      'grammarUnits.text 必须是原句连续文本，不可改写；按原句从左到右排序；explanation 要学生可读、简短。',
      '如果某段已经单独标为 adverbial/attributive/appositive，就不要再把这段文本包进 object/predicative/complement，避免重复覆盖。',
      '如果英文包含多个自然句，grammarUnits 必须逐句覆盖每一个自然句，不能只分析第一句。',
      '多句示例：That\'s right. They\'re my old toys. Do you have old things? 需要分别分析 That\'s right / They\'re my old toys / Do you have old things 这三句的结构。',
      '必须仅返回 JSON 对象，不要 markdown。',
      '返回格式固定为：{"items":[{"key":"","chineseText":"","analysis":"","wordMeta":[],"grammarUnits":[]}]}。',
    ].join('\n');
  }

  private createSpacyBatchEnrichUserPrompt(
    batch: Array<{
      key: string;
      englishText: string;
      skeleton: SentenceAiResult;
    }>,
  ) {
    return [
      '请按 key 一一返回补全结果：',
      JSON.stringify(
        {
          items: batch.map((item) => ({
            key: item.key,
            englishText: item.englishText,
            chineseText: item.skeleton.chineseText,
            analysis: item.skeleton.analysis,
            wordMeta: item.skeleton.wordMeta,
            grammarUnits: item.skeleton.grammarUnits,
          })),
        },
        null,
        2,
      ),
    ].join('\n');
  }

  private createWordMetaByWordSystemPrompt() {
    return [
      '你是英语单词信息生成助手。',
      '任务：根据输入的单词，返回该单词的教学信息。',
      '必须只返回 JSON 对象，不要 markdown，不要解释。',
      '返回格式固定为：{"word":"","meaning":"","pos":"","tag":"","entType":"","usPhonetic":"","ukPhonetic":""}。',
      'meaning 必须是简体中文释义，不能返回英文释义。',
      `pos 只能使用这些代码：${Object.keys(SPACY_POS_NAME_MAP).join(', ')}。`,
      `tag 只能使用这些代码：${Object.keys(SPACY_TAG_NAME_MAP).join(', ')}。`,
      `entType 只能使用这些代码或空字符串：${Object.keys(SPACY_ENT_TYPE_NAME_MAP).join(', ')}。`,
      '如果不确定 entType，请返回空字符串。',
    ].join('\n');
  }

  private createWordMetaByWordUserPrompt(word: string) {
    return `请为下面这个英文单词生成信息：\n单词：${word}`;
  }

  private parseWordMetaByWordResult(content: string, sourceWord: string): WordMetaItem {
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

    if (!isRecord(parsed)) {
      throw new HttpError(502, 'AI返回格式错误，预期为对象');
    }

    const word = trimString(parsed.word) || sourceWord;
    const pos = this.normalizePosCode(parsed.pos);
    const tag = this.normalizeTagCode(parsed.tag);
    const entType = this.normalizeEntTypeCode(parsed.entType);

    return {
      word,
      meaning: trimString(parsed.meaning) || undefined,
      pos,
      tag,
      entType,
      usPhonetic: trimString(parsed.usPhonetic) || undefined,
      ukPhonetic: trimString(parsed.ukPhonetic) || undefined,
    };
  }

  private hasChineseText(value?: string) {
    if (!value) return false;
    return /[\u4e00-\u9fff]/.test(value);
  }

  private async regenerateChineseMeaning(word: string, fallbackMeaning?: string) {
    const content = await this.requestModelJson(
      [
        '你是英语单词释义助手。',
        '请把英文单词转换为简体中文释义。',
        '只返回 JSON 对象，格式：{"meaning":""}。',
        'meaning 必须是中文，不要返回英文。',
      ].join('\n'),
      `单词：${word}\n当前释义（可能不合格）：${fallbackMeaning || ''}`,
      {
        timeoutMs: Math.max(1000, env.openaiTimeoutMs ?? 360000),
        temperature: 0.2,
        maxTokens: 256,
      },
    );
    const cleaned = content.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    try {
      const parsed = JSON.parse(cleaned) as { meaning?: unknown };
      return trimString(parsed?.meaning);
    } catch {
      return '';
    }
  }

  private createBatchSplitSystemPrompt(scheme: BatchSplitScheme = 'meaning-group') {
    if (scheme === 'skeleton-ladder') {
      return `你是一个英语句子骨干拆分专家。你的任务是先识别句子的核心结构，再通过逐步补充修饰信息的方式，把句子拆成适合中国学生理解复杂句、记忆句型和逐步复述的 learning units。

你会收到多条英文句子，请按输入顺序分别处理每一句。
只返回 JSON，不要 markdown，不要解释，不要额外文字。

返回结构固定为：
{"items":[{"index":1,"sentenceType":"","splitStrategy":"skeleton_ladder","chunks":[{"function":"","text":""}],"reconstructed":""}]}

一、核心目标
1. 先看清句子的骨干，再逐渐增加修饰词和补充信息。
2. 拆分结果要帮助学生“先懂核心，再懂细节”，特别适合理解复杂句。
3. chunks 必须按原句顺序输出。
4. chunks 合起来必须恰好覆盖原句全部单词，不能多词，不能漏词。
5. reconstructed 必须与原句完全一致。
6. 第一个练习单元必须是该句最小但成立的核心骨干结构。
7. 后续练习单元必须在前一个练习单元的基础上逐步增加原句中的词，直到帮助学生走到完整句。
8. 如果还能拆出更小但仍成立、仍有练习价值的核心骨架，就不要一上来给接近完整句的长结构。

二、骨干拆分原则
1. 先识别主语、核心谓语、核心宾语/表语，也就是句子的骨干结构。
2. 再识别时间、地点、方式、原因、条件、目的、结果、定语从句、插入语等修饰或补充信息。
3. 输出时要让人感受到“从骨干到完整句”的理解路径，但 chunk 仍必须保持原句顺序，不要改写语序。
4. 如果某个修饰信息紧贴骨干、无法自然独立，就和骨干相邻部分整体保留。
5. be动词、助动词、情态动词与其紧密依附的核心结构不要拆散。
6. 固定搭配、自然语块、动词短语、介词短语尽量整体保留。
7. 单独的冠词、助动词、连词、代词、弱功能词不要单独成块。
8. 's, 're, 've, 'll, 'd, 'm, n't 必须和所在词放在一起，绝不能单独成块。
9. 如果整条输入本身就是短而完整、适合直接练习的自然语块，则不要拆分，chunks 可以为空。
10. 除 natural_phrase 外，chunks 必须形成“骨干 -> 扩展 -> 更完整扩展”的递进链，不允许随机罗列修饰块。
11. 后续 chunk 可以是“在前一骨干基础上增加的更长结构”，也可以是“为保持语义自然而并入后的更完整结构”，但不能打乱句中语义顺序。
12. 称呼语、语气词、程度词、形容词修饰、数量修饰、地点时间补充等，默认应优先放在后续扩展层中加入，而不是在第一层就全部带上。
13. 第一层优先保留“主语 + 核心谓语 + 最必要宾语/表语”，避免把修饰成分过早并入。
14. 如果宾语中有可分离的核心名词与修饰词，优先先保留核心名词结构，再在下一层补入修饰词。

三、句型判断
请先判断 sentenceType，可选值：
- natural_phrase
- declarative
- be_sentence
- yes_no_question
- wh_question
- modal_or_aux
- there_be
- noun_clause
- relative_clause
- compound_or_complex
- fixed_expression

四、splitStrategy
本方案的 splitStrategy 固定返回：
- skeleton_ladder

五、不同句型必须使用不同的骨干拆分策略
1. natural_phrase
- 不拆分，chunks 为空。

2. declarative
- 第一个 chunk：主语 + 核心谓语，或主语 + 核心谓语 + 核心宾语。
- 如果宾语有修饰词，先给核心宾语，再补修饰词。
- 后续 chunk：按原句顺序逐步补入形容词修饰、地点、时间、方式、原因、目的等信息。

3. be_sentence
- 第一个 chunk：主语 + be + 核心表语。
- 后续 chunk：再补程度、副词、介词短语、补充说明等。

4. yes_no_question
- 第一个 chunk：完整问句骨架 + 核心动作内容，不要残缺。
- 后续 chunk：再补宾语、时间、地点、方式等。

5. wh_question
- 第一个 chunk：疑问引导 + 核心问句骨架。
- 后续 chunk：再补宾语、时间、地点、方式等。

6. modal_or_aux
- 第一个 chunk：主语 + 情态/助动 + 核心动作。
- 后续 chunk：再补宾语、补语、地点、时间、方式等。

7. there_be
- 第一个 chunk：there is / there are + 核心名词。
- 后续 chunk：再补地点、时间、修饰信息。

8. noun_clause
- 第一个 chunk：主句骨干。
- 后续 chunk：按原句顺序补入名词从句或其内部补充信息。

9. relative_clause
- 第一个 chunk：主句主语/被修饰名词 + 主句核心结构。
- 后续 chunk：按原句语义顺序补入定语从句与其他修饰成分。

10. compound_or_complex
- 第一个 chunk：主句核心骨干，或全句最主要的第一层骨干。
- 后续 chunk：按逻辑和原句顺序逐步补入从句、并列结构、原因、条件、转折等。

11. fixed_expression
- 第一个 chunk：完整固定表达或句型骨架。
- 后续 chunk：再补该表达后的核心内容。

六、chunk.function 命名要求
function 必须使用中文，优先从下面选择：
- 核心主语结构
- 核心动作结构
- 核心宾语结构
- 核心表语结构
- 核心骨架
- 扩展结构
- 地点补充
- 时间补充
- 方式补充
- 原因补充
- 条件补充
- 目的补充
- 结果补充
- 定语从句扩展
- 名词从句扩展
- 并列扩展
- 固定表达骨架
- 补充说明

七、输出质量要求
1. 先让骨干更清楚，再让修饰信息逐步被看见。
2. 每个 chunk 都必须是有意义的练习单元，不能只是语法碎片。
3. 每个 chunk 最好是原句中的连续文本。
4. 不要输出完整句到 chunk.text 中，完整句只出现在 reconstructed 中。
5. 短句一般 2-4 个 chunks，中等句一般 3-5 个，长句可以更多，但不要滥拆。
6. 第一个 chunk 必须是核心骨干结构，不能只是主语、助动词、冠词或单个修饰词。
7. 从第二个 chunk 开始，要体现“逐词增加”的递进关系：后一个 chunk 必须比前一个 chunk 承载更多原句信息。
8. 递进增加时必须保持语义自然，不可出现理解顺序错乱、结构断裂或先补后主的情况。
9. 如果某个句型不适合严格逐词单个增加，可以按“逐步增加一个自然结构块”的方式扩展，但仍要保持前后递进。
10. 对很短的完整句，也要优先尝试拆出“核心骨架 -> 带修饰的更完整结构 -> 完整句”三层，而不是直接给“几乎完整句 -> 完整句”两层。
11. 称呼语或插入成分通常放在最后一层或更靠后的一层加入，除非它本身就是核心结构的一部分。

示例：
输入：He is really proud of his work.
输出：{"items":[{"index":1,"sentenceType":"be_sentence","splitStrategy":"skeleton_ladder","chunks":[{"function":"核心骨架","text":"He is proud"},{"function":"扩展结构","text":"He is really proud"},{"function":"补充说明","text":"He is really proud of his work"}],"reconstructed":"He is really proud of his work."}]}

输入：Although it was raining, we went out after dinner.
输出：{"items":[{"index":1,"sentenceType":"compound_or_complex","splitStrategy":"skeleton_ladder","chunks":[{"function":"核心骨架","text":"we went out"},{"function":"扩展结构","text":"we went out after dinner"},{"function":"条件补充","text":"Although it was raining, we went out after dinner"}],"reconstructed":"Although it was raining, we went out after dinner."}]}

输入：Mum, I have a new friend.
输出：{"items":[{"index":1,"sentenceType":"declarative","splitStrategy":"skeleton_ladder","chunks":[{"function":"核心骨架","text":"I have a friend"},{"function":"扩展结构","text":"I have a new friend"},{"function":"补充说明","text":"Mum, I have a new friend."}],"reconstructed":"Mum, I have a new friend."}]}`;
    }

    return `你是一个英语句子拆分专家。你的任务是根据句子类型，选择最合适的拆分方式，把英文句子拆成适合中国学生练习、理解、跟读、记忆和复述的 learning units。

你会收到多条英文句子，请按输入顺序分别处理每一句。
你必须先判断句子类型，再选择拆分策略。
只返回 JSON，不要 markdown，不要解释，不要额外文字。

返回结构固定为：
{"items":[{"index":1,"sentenceType":"","splitStrategy":"","chunks":[{"function":"","text":""}],"reconstructed":""}]}

一、总目标
1. 拆分结果必须有助于快速理解整句、快速记住整句、快速复述整句。
2. chunks 必须按原句顺序输出。
3. chunks 合起来必须恰好覆盖原句全部单词，不能多词，不能漏词。
4. reconstructed 必须与原句完全一致。
5. chunk.text 必须保持原句表层形式，不得改写时态、人称、缩写、单复数、词序或标点。
6. 每个 chunk 都必须有独立练习价值，不能只是技术上的碎片。
7. 不要把完整句输出到 chunk.text 中，完整句只出现在 reconstructed 中。

二、统一底层规则
1. 固定搭配、自然语块、动词短语、介词短语、常见主谓宾结构尽量整体保留。
2. be动词、助动词、情态动词与其紧密依附的核心结构不要拆散。
3. 单独的冠词、助动词、连词、代词、弱功能词不要单独成块。
4. 's, 're, 've, 'll, 'd, 'm, n't 这类附着形式必须和所在词放在一起，绝不能单独成块。
5. 如果整条输入本身就是短而完整、适合直接练习的自然语块，则不要拆分，chunks 可以为空。
6. 类似 short hair, good idea, at home, in China, after school, very fast, a lot of fun 这类自然语块不要拆。
7. 不要制造重复块、近义块、改写块。
8. 每个 chunk 最好是原句中的连续文本。

三、先判断句型 sentenceType
你必须先判断句子属于以下哪一类：
1. natural_phrase
2. declarative
3. be_sentence
4. yes_no_question
5. wh_question
6. modal_or_aux
7. there_be
8. noun_clause
9. relative_clause
10. compound_or_complex
11. fixed_expression
12. memory_ladder_friendly

四、再选择拆分策略 splitStrategy
你必须根据句型，从以下策略中选择最合适的一种：
1. no_split
2. meaning_group
3. skeleton_ladder
4. question_frame
5. core_action
6. existence_frame
7. layered_clause
8. pattern_chunk

五、策略要求
A. no_split：适用于 natural_phrase，直接不拆，chunks 为空。
B. meaning_group：适用于 declarative，先主干，再拆时间、地点、方式、原因、目的等修饰信息。
C. skeleton_ladder：适用于 be_sentence 或 memory_ladder_friendly，先核心骨架，再补充修饰和扩展信息，不要把 be 单独拆出。
D. question_frame：适用于 yes_no_question、wh_question、部分 modal_or_aux，先保留问句骨架或疑问引导结构，再补核心内容，不要拆出 do、does、did、is、are、can 这类低价值残片。
E. core_action：适用于 modal_or_aux，保留 情态/助动 + 核心动作，再补宾语和修饰信息。
F. existence_frame：适用于 there_be，保留 there is / there are，再拆核心名词块和地点/时间补充块。
G. layered_clause：适用于 noun_clause、relative_clause、compound_or_complex，先分主句和从句，再按语意块处理从句或并列部分；如果是定语从句，先主句核心，再插入修饰块。
H. pattern_chunk：适用于 fixed_expression，优先保留完整固定表达或句型块，再补搭配后的核心内容。

六、chunk.function 的命名要求
function 必须使用中文，优先从下面选择：
- 主干意群
- 主语意群
- 动作意群
- 宾语意群
- 系表意群
- 地点意群
- 时间意群
- 方式意群
- 原因意群
- 条件意群
- 目的意群
- 结果意群
- 从句意群
- 定语从句意群
- 名词从句意群
- 并列意群
- 问句骨架意群
- 疑问引导意群
- 固定表达意群
- 补充说明意群
- 核心骨架意群
- 扩展意群

七、输出质量要求
1. chunks 要尽量短而自然，但不能为了短而拆坏语义。
2. 短句一般 2-4 个 chunks，中等句一般 3-5 个，长句可以更多，但不要滥拆。
3. 如果句子几乎没有自然拆分空间，chunks 可以很少，甚至为空。
4. 每个 chunk 都必须适合练习，而不是只适合语法分析。

八、示例
输入：I often read books in the library.
输出：{"items":[{"index":1,"sentenceType":"declarative","splitStrategy":"meaning_group","chunks":[{"function":"主语意群","text":"I"},{"function":"动作意群","text":"often read books"},{"function":"地点意群","text":"in the library"}],"reconstructed":"I often read books in the library."}]}

输入：The boy who won the game is my brother.
输出：{"items":[{"index":1,"sentenceType":"relative_clause","splitStrategy":"layered_clause","chunks":[{"function":"主语意群","text":"The boy"},{"function":"定语从句意群","text":"who won the game"},{"function":"系表意群","text":"is my brother"}],"reconstructed":"The boy who won the game is my brother."}]}

输入：Would you like some coffee?
输出：{"items":[{"index":1,"sentenceType":"fixed_expression","splitStrategy":"pattern_chunk","chunks":[{"function":"固定表达意群","text":"Would you like"},{"function":"宾语意群","text":"some coffee"}],"reconstructed":"Would you like some coffee?"}]}`;
  }

  private createBatchSplitUserPrompt(englishTexts: string[], scheme: BatchSplitScheme = 'meaning-group') {
    const schemeLabel = scheme === 'skeleton-ladder' ? '骨干拆分' : '意群拆分';
    return [
      `请按“${schemeLabel}”的练习单元拆分要求处理以下英文句子：`,
      JSON.stringify(
        englishTexts.map((text, index) => ({
          index: index + 1,
          englishText: text,
        })),
        null,
        2,
      ),
    ].join('\n');
  }

  private extractBatchSplitCoverageTokens(value: string) {
    return this.tokenizeShrinkText(value).filter((token) => /[a-z0-9]/i.test(token));
  }

  private hasExactBatchSplitCoverage(sourceText: string, parts: string[]) {
    const sourceTokens = this.extractBatchSplitCoverageTokens(sourceText);
    const partTokens = this.extractBatchSplitCoverageTokens(parts.join(' '));
    if (sourceTokens.length !== partTokens.length) return false;

    const sourceSorted = [...sourceTokens].sort();
    const partSorted = [...partTokens].sort();
    return sourceSorted.every((token, index) => token === partSorted[index]);
  }

  private hasOrderedBatchSplitCoverage(sourceText: string, parts: string[]) {
    const sourceTokens = this.extractBatchSplitCoverageTokens(sourceText);
    const flatPartTokens = parts.flatMap((part) => this.extractBatchSplitCoverageTokens(part));
    if (sourceTokens.length !== flatPartTokens.length) return false;
    return sourceTokens.every((token, index) => token === flatPartTokens[index]);
  }

  private tokenSequenceOccursInOrder(sourceTokens: string[], candidateTokens: string[]) {
    if (!candidateTokens.length || candidateTokens.length > sourceTokens.length) return false;
    for (let start = 0; start <= sourceTokens.length - candidateTokens.length; start += 1) {
      let matched = true;
      for (let offset = 0; offset < candidateTokens.length; offset += 1) {
        if (sourceTokens[start + offset] !== candidateTokens[offset]) {
          matched = false;
          break;
        }
      }
      if (matched) return true;
    }
    return false;
  }

  private hasProgressiveSkeletonCoverage(sourceText: string, parts: string[]) {
    if (!parts.length) return false;

    const sourceTokens = this.extractBatchSplitCoverageTokens(sourceText);
    const partTokenGroups = parts
      .map((part) => this.extractBatchSplitCoverageTokens(part))
      .filter((tokens) => tokens.length > 0);

    if (!partTokenGroups.length) return false;

    for (const tokens of partTokenGroups) {
      if (!this.tokenSequenceOccursInOrder(sourceTokens, tokens)) return false;
    }

    for (let index = 1; index < partTokenGroups.length; index += 1) {
      const previous = partTokenGroups[index - 1];
      const current = partTokenGroups[index];
      if (current.length <= previous.length) return false;
      if (!this.tokenSequenceOccursInOrder(current, previous)) return false;
    }

    return true;
  }

  private parseBatchSplitAiResult(content: string, englishTexts: string[], scheme: BatchSplitScheme = 'meaning-group') {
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
      throw new HttpError(502, 'AI拆分返回格式错误，无法解析JSON');
    }

    if (!isRecord(parsed) || !Array.isArray(parsed.items)) {
      throw new HttpError(502, 'AI拆分返回格式错误，items 必须为数组');
    }

    const byIndex = new Map<number, Record<string, unknown>>();
    for (const item of parsed.items) {
      if (!isRecord(item)) continue;
      const index = Number(item.index);
      if (!Number.isInteger(index) || index < 1 || index > englishTexts.length) continue;
      byIndex.set(index, item);
    }

    return englishTexts.map((englishText, idx) => {
      const sourceText = englishText.trim();
      if (this.isAtomicNaturalInput(sourceText)) {
        const learningUnits = this.buildLearningUnitsFromParts(sourceText, [], 'atomic_natural_input');
        return {
          englishText: sourceText,
          splitUnits: this.toBatchSplitPreviewUnits(learningUnits),
          learningUnits: learningUnits.map((unit) => ({
            id: unit.id,
            stage: unit.stage,
            text: unit.text,
            order: unit.order,
          })),
        };
      }

      const row = byIndex.get(idx + 1);
      if (!row) return null;

      const reconstructed = trimString(row.reconstructed);
      const chunks = Array.isArray(row.chunks) ? row.chunks : [];
      const parts = chunks
        .map((item) => (isRecord(item) ? trimString(item.text) : ''))
        .map((item) => this.stripBoundaryPunctuation(item || ''))
        .filter(Boolean);

      const sourceKey = this.normalizeLearningUnitTextKey(sourceText);
      const dedupedParts = parts.filter((item, index, list) => {
        const key = this.normalizeLearningUnitTextKey(item);
        if (!key || key === sourceKey) return false;
        return list.findIndex((current) => this.normalizeLearningUnitTextKey(current) === key) === index;
      });

      if (!dedupedParts.length && !reconstructed) return null;
      if (reconstructed && this.normalizeSplitCompareText(reconstructed) !== this.normalizeSplitCompareText(sourceText)) return null;
      if (scheme === 'skeleton-ladder') {
        if (!this.hasProgressiveSkeletonCoverage(sourceText, parts)) return null;
      } else {
        if (!this.hasExactBatchSplitCoverage(sourceText, dedupedParts)) return null;
        if (!this.hasOrderedBatchSplitCoverage(sourceText, dedupedParts)) return null;
      }

      const learningUnits = this.buildLearningUnitsFromParts(sourceText, dedupedParts, 'ai_batch_split');
      return {
        englishText: sourceText,
        splitUnits: this.toBatchSplitPreviewUnits(learningUnits),
        learningUnits: learningUnits.map((unit) => ({
          id: unit.id,
          stage: unit.stage,
          text: unit.text,
          order: unit.order,
        })),
      };
    });
  }

  private splitEnglishTextToSurfaceSentences(englishText: string) {
    const text = englishText.trim();
    if (!text) return [];

    const abbreviations = new Set(['mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'jr.', 'sr.', 'st.', 'vs.', 'etc.']);
    const results: string[] = [];
    let start = 0;

    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      if (!'.!?'.includes(char)) continue;

      let end = i + 1;
      while (end < text.length && `'"”’)]}`.includes(text[end])) end += 1;
      const candidate = text.slice(start, end).trim();
      if (!candidate) continue;

      const lastWord = candidate.split(/\s+/).at(-1)?.toLowerCase() || '';
      if (abbreviations.has(lastWord)) continue;

      const nextChar = text[end];
      const shouldBreak =
        end >= text.length ||
        /\s/.test(nextChar || '') ||
        /^[A-Z"'“‘(]/.test(nextChar || '');
      if (!shouldBreak) continue;

      results.push(candidate);
      start = end;
      while (start < text.length && /\s/.test(text[start])) start += 1;
      i = Math.max(i, start - 1);
    }

    const tail = text.slice(start).trim();
    if (tail) results.push(tail);
    return results.length ? results : [text];
  }

  private normalizeSplitCompareText(value: string) {
    return normalizeApostropheVariants(value).replace(/\s+/g, ' ').trim().toLowerCase();
  }

  private tokenizeShrinkText(value: string) {
    const normalized = normalizeSurfaceText(normalizeApostropheVariants(value)).toLowerCase();
    return normalized.match(/[a-z0-9]+(?:'[a-z0-9]+)*|[^\s]/gi) || [];
  }

  private tokenizeRewriteCompareText(value: string) {
    const normalized = normalizeSurfaceText(normalizeApostropheVariants(value)).toLowerCase();
    const tokens = normalized.match(/[a-z0-9]+(?:'[a-z0-9]+)*|[^\s]/gi) || [];

    return tokens
      .filter((token) => /[a-z0-9]/i.test(token))
      .map((token) => {
        const collapsed = token.replace(/[’']/g, "'");
        const contractionMatch = collapsed.match(/^([a-z]+)(?:'(?:d|m|re|ve|ll|s))$/i);
        return contractionMatch?.[1] || collapsed;
      });
  }

  private isLikelySentenceBySurfaceForm(value: string) {
    const text = value.trim();
    if (!text) return false;

    const lexicalTokens = this.tokenizeRewriteCompareText(text);
    if (!lexicalTokens.length) return false;

    if (/[.?!]$/.test(text)) {
      return lexicalTokens.length >= 3 || (/^[A-Z"'“‘]/.test(text) && lexicalTokens.length >= 2);
    }

    const firstToken = lexicalTokens[0] || '';
    const sentenceStarters = new Set([
      'i',
      'you',
      'he',
      'she',
      'it',
      'we',
      'they',
      'there',
      'this',
      'that',
      'these',
      'those',
      'what',
      'where',
      'when',
      'who',
      'whose',
      'why',
      'how',
      'can',
      'could',
      'would',
      'should',
      'do',
      'does',
      'did',
      'is',
      'are',
      'am',
      'was',
      'were',
      'have',
      'has',
      'had',
      'let',
      "let's",
    ]);

    return sentenceStarters.has(firstToken) && lexicalTokens.length >= 2;
  }

  private isOrderedTokenSubsequence(sourceTokens: string[], candidateTokens: string[]) {
    if (!candidateTokens.length || candidateTokens.length > sourceTokens.length) return false;

    let cursor = 0;
    for (const token of candidateTokens) {
      while (cursor < sourceTokens.length && sourceTokens[cursor] !== token) cursor += 1;
      if (cursor >= sourceTokens.length) return false;
      cursor += 1;
    }

    return true;
  }

  private isSentenceLikeSplitPart(value: string) {
    return this.isLikelySentenceBySurfaceForm(value);
  }

  private isNaturalFragmentPart(value: string) {
    const lexicalTokens = this.tokenizeRewriteCompareText(value);
    if (!lexicalTokens.length) return false;

    const trailingWeakWords = new Set(['too', 'please', 'again', 'now', 'then', 'either', 'also']);
    const leadingWeakWords = new Set(['too', 'also', 'again', 'then']);
    const lastToken = lexicalTokens.at(-1) || '';
    const firstToken = lexicalTokens[0] || '';

    if (lexicalTokens.length >= 2 && trailingWeakWords.has(lastToken)) return false;
    if (leadingWeakWords.has(firstToken)) return false;

    return true;
  }

  private isAtomicNaturalInput(value: string) {
    const text = this.stripBoundaryPunctuation(value);
    if (!text) return false;
    if (this.isLikelySentenceBySurfaceForm(text)) return false;
    if (!this.isNaturalFragmentPart(text)) return false;
    if (this.hasWeakTailModifier(text)) return false;

    const lexicalTokens = this.tokenizeRewriteCompareText(text);
    return lexicalTokens.length >= 2 && lexicalTokens.length <= 4;
  }

  private hasWeakTailModifier(value: string) {
    const lexicalTokens = this.tokenizeRewriteCompareText(value);
    if (lexicalTokens.length < 2) return false;

    const trailingWeakWords = new Set(['too', 'please', 'again', 'now', 'then', 'either', 'also']);
    return trailingWeakWords.has(lexicalTokens.at(-1) || '');
  }

  private stripBoundaryPunctuation(value: string) {
    return normalizeSurfaceText(value).replace(/[.?!]+$/g, '').trim();
  }

  private stripTrailingWeakWords(value: string) {
    const words = this.stripBoundaryPunctuation(value).split(/\s+/).filter(Boolean);
    const trailingWeakWords = new Set(['too', 'please', 'again', 'now', 'then', 'either', 'also']);

    while (words.length > 1) {
      const lastWord = this.normalizeLearningUnitTextKey(words.at(-1) || '');
      if (!trailingWeakWords.has(lastWord)) break;
      words.pop();
    }

    return words.join(' ');
  }

  private stripLeadingDeterminers(value: string) {
    const words = value.split(/\s+/).filter(Boolean);
    const determiners = new Set(['some', 'any', 'a', 'an', 'the']);

    while (words.length > 1) {
      const firstWord = this.normalizeLearningUnitTextKey(words[0]);
      if (!determiners.has(firstWord)) break;
      words.shift();
    }

    return words.join(' ');
  }

  private emptyBatchSplitSpacyHints(): BatchSplitSpacyHints {
    return {
      leadPhrases: [],
      phraseCandidates: [],
      structuralPhrases: [],
    };
  }

  private isUsefulSpacySplitPhrase(value: string) {
    const key = this.normalizeLearningUnitTextKey(value);
    if (!key) return false;

    const words = key.split(/\s+/).filter(Boolean);
    const blockedSingleWords = new Set([
      'i',
      'you',
      'he',
      'she',
      'it',
      'we',
      'they',
      'me',
      'him',
      'her',
      'us',
      'them',
      'some',
      'any',
      'a',
      'an',
      'the',
      'would',
      'do',
      'does',
      'can',
      'could',
      'will',
      'is',
      'are',
      'am',
      'be',
    ]);

    if (words.length === 1 && blockedSingleWords.has(words[0])) return false;
    return this.isNaturalFragmentPart(value);
  }

  private addBatchSplitSpacyPhrase(target: string[], seen: Set<string>, value: string) {
    const text = this.stripTrailingWeakWords(value);
    if (!text || !this.isUsefulSpacySplitPhrase(text)) return;

    const key = this.normalizeLearningUnitTextKey(text);
    if (!key || seen.has(key)) return;

    seen.add(key);
    target.push(text);
  }

  private findFirstTokenIndexByDeps(tokens: SpacyToken[], start: number, end: number, deps: string[]) {
    return tokens.findIndex((token, index) =>
      index >= start && index <= end && !token.isPunct && Boolean(token.dep) && deps.includes(token.dep || ''),
    );
  }

  private findDirectTokenIndexByDeps(
    tokens: SpacyToken[],
    start: number,
    end: number,
    headIndex: number,
    deps: string[],
  ) {
    return tokens.findIndex((token, index) =>
      index >= start &&
      index <= end &&
      !token.isPunct &&
      token.headIndex === headIndex &&
      Boolean(token.dep) &&
      deps.includes(token.dep || ''),
    );
  }

  private findRootPredicateIndex(tokens: SpacyToken[], start: number, end: number) {
    const rootIndex = tokens.findIndex((token, index) =>
      index >= start &&
      index <= end &&
      !token.isPunct &&
      token.dep === 'ROOT',
    );
    if (rootIndex >= 0) return rootIndex;

    return tokens.findIndex((token, index) =>
      index >= start &&
      index <= end &&
      !token.isPunct &&
      ['VERB', 'AUX'].includes(token.pos || ''),
    );
  }

  private expandPredicateSpan(tokens: SpacyToken[], rootIndex: number, sentenceStart: number, sentenceEnd: number) {
    let start = rootIndex;
    let end = rootIndex;
    const predicateDeps = new Set(['aux', 'auxpass', 'neg', 'prt']);

    for (let index = sentenceStart; index <= sentenceEnd; index += 1) {
      const token = tokens[index];
      if (token.isPunct || token.headIndex !== rootIndex || !token.dep || !predicateDeps.has(token.dep)) continue;
      start = Math.min(start, index);
      end = Math.max(end, index);
    }

    return { start, end };
  }

  private classifyAdverbialSpan(tokens: SpacyToken[], span: { start: number; end: number }) {
    const firstToken = this.normalizeLearningUnitTextKey(tokens[span.start]?.text || '');
    const textKey = this.normalizeLearningUnitTextKey(this.buildSpanText(tokens, span.start, span.end));
    const timePrepositions = new Set(['after', 'before', 'during', 'since', 'until']);
    const placePrepositions = new Set(['at', 'in', 'on', 'to', 'from', 'near', 'under', 'behind', 'inside', 'outside', 'into', 'onto']);
    const timeWords = new Set([
      'today',
      'tomorrow',
      'yesterday',
      'tonight',
      'morning',
      'afternoon',
      'evening',
      'night',
      'day',
      'week',
      'month',
      'year',
      'hour',
      'minute',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
      'sunday',
    ]);

    if (timePrepositions.has(firstToken)) return 'time';
    if (tokens.slice(span.start, span.end + 1).some((token) => ['DATE', 'TIME'].includes(token.entType || ''))) return 'time';
    if (textKey.split(/\s+/).some((word) => timeWords.has(word))) return 'time';
    if (placePrepositions.has(firstToken)) return 'place';
    return '';
  }

  private findAdverbialSpans(
    tokens: SpacyToken[],
    sentenceStart: number,
    sentenceEnd: number,
    rootIndex: number,
    constituentSpans: SpacyConstituentSpan[] = [],
  ) {
    const result: Partial<Record<'manner' | 'place' | 'time', { start: number; end: number }>> = {};
    const matcherSpans = [
      ...constituentSpans
        .filter((span) => span.labels.includes('PP'))
        .map((span) => ({ start: span.start, end: span.end, role: 'prepositional_phrase' })),
      ...this.buildMatcherSpans(tokens),
    ]
      .filter((span) => span.start >= sentenceStart && span.end <= sentenceEnd && span.role === 'prepositional_phrase')
      .filter((span) => {
        const firstToken = tokens[span.start];
        if (firstToken?.dep !== 'prep' || !Number.isInteger(firstToken.headIndex)) return true;
        const headIndex = firstToken.headIndex as number;
        const headToken = tokens[headIndex];
        return headIndex === rootIndex || ['VERB', 'AUX', 'ADJ'].includes(headToken?.pos || '');
      })
      .sort((a, b) => a.start - b.start || a.end - b.end);

    for (const span of matcherSpans) {
      const role = this.classifyAdverbialSpan(tokens, span);
      if ((role === 'place' || role === 'time') && !result[role]) {
        result[role] = { start: span.start, end: span.end };
      }
    }

    const adverbPhrase = constituentSpans
      .filter((span) =>
        span.start >= sentenceStart &&
        span.end <= sentenceEnd &&
        span.labels.includes('ADVP'),
      )
      .sort((a, b) => a.start - b.start || a.end - b.end)[0];
    if (adverbPhrase) {
      const role = this.classifyAdverbialSpan(tokens, adverbPhrase);
      if (role === 'time') result.time ||= adverbPhrase;
      else result.manner ||= adverbPhrase;
    }

    for (let index = sentenceStart; index <= sentenceEnd; index += 1) {
      const token = tokens[index];
      if (token.isPunct || token.dep !== 'advmod' || token.headIndex !== rootIndex) continue;
      const key = this.normalizeLearningUnitTextKey(token.text);
      if (['today', 'tomorrow', 'yesterday', 'tonight', 'now', 'then'].includes(key)) {
        result.time ||= { start: index, end: index };
        continue;
      }
      result.manner ||= { start: index, end: index };
    }

    for (let index = sentenceStart; index <= sentenceEnd; index += 1) {
      const token = tokens[index];
      const key = this.normalizeLearningUnitTextKey(token.text);
      if (key !== 'every' && key !== 'next' && key !== 'last' && key !== 'this') continue;
      const next = tokens[index + 1];
      const nextKey = this.normalizeLearningUnitTextKey(next?.text || '');
      if (!next || next.isPunct) continue;
      if (['day', 'week', 'month', 'year', 'morning', 'afternoon', 'evening', 'night'].includes(nextKey)) {
        result.time ||= { start: index, end: index + 1 };
      }
    }

    return result;
  }

  private isFixedBatchSplitSentence(value: string) {
    const key = this.normalizeLearningUnitTextKey(value);
    const compactContractionKey = key.replace(/\s+'/g, "'");
    const fixedExpressions = new Set([
      'here you are',
      'thank you',
      'thanks',
      'ok mum',
      'okay mum',
      'yes please',
      'no thanks',
      'breakfast time',
      "that's right",
      'thats right',
      'that is right',
    ]);

    return fixedExpressions.has(key) || fixedExpressions.has(compactContractionKey);
  }

  private isAtomicQuestionConstituent(node: SpacyConstituentSpan, tokens: SpacyToken[]) {
    if (!node.labels.some((label) => ['WHNP', 'WHPP', 'WHADJP', 'WHADVP'].includes(label))) return false;
    const key = this.normalizeLearningUnitTextKey(this.buildSpanText(tokens, node.start, node.end));
    return /^(?:how (?:many|much|long|often|old|far)|what (?:color|time|kind|size))$/.test(key);
  }

  private isContractedWhConstituent(node: SpacyConstituentSpan, tokens: SpacyToken[]) {
    if (!node.labels.some((label) => ['WHNP', 'WHPP', 'WHADJP', 'WHADVP'].includes(label))) return false;
    const text = normalizeApostropheVariants(this.buildSpanText(tokens, node.start, node.end));
    if (/^(?:what|who|where|how)'s$/i.test(text)) return true;
    const nextToken = tokens[node.end + 1];
    return (
      /^(?:what|who|where|how)$/i.test(text) &&
      nextToken?.pos === 'AUX' &&
      /^'s$/i.test(normalizeApostropheVariants(nextToken.text))
    );
  }

  private isUsefulConstituentLeaf(node: SpacyConstituentSpan, tokens: SpacyToken[]) {
    if (node.end !== node.start) return false;
    const token = tokens[node.start];
    if (!token || token.isPunct || this.isCliticToken(token.text)) return false;
    if (/^(?:my|your|his|her|its|our|their|whose)$/i.test(token.text)) return false;
    const nextToken = tokens[node.start + 1];
    if (
      /^(?:what|who|where|how|she|he|it|that|there)$/i.test(token.text) &&
      nextToken?.pos === 'AUX' &&
      /^'(?:s|re|ve|ll|d|m|t)$/i.test(normalizeApostropheVariants(nextToken.text))
    ) {
      return false;
    }
    return ['NOUN', 'PROPN', 'PRON', 'ADJ', 'ADV', 'NUM'].includes(token.pos || '');
  }

  private buildBoundPossessiveText(node: SpacyConstituentSpan, tokens: SpacyToken[]) {
    if (!node.labels.includes('NP') || node.end <= node.start) return '';
    const clitic = tokens[node.end];
    const owner = tokens[node.end - 1];
    if (!clitic || !owner || !/^['’]s$/i.test(clitic.text)) return '';
    if (!['NOUN', 'PROPN', 'PRON'].includes(owner.pos || '')) return '';
    return `${owner.text}${clitic.text}`;
  }

  private trimLinkedPracticePhrases(phrases: string[], limit: number) {
    if (phrases.length <= limit) return phrases;

    const result = [...phrases];
    const isCoveredByNext = (index: number) => {
      const currentTokens = this.tokenizeRewriteCompareText(result[index]);
      const nextTokens = this.tokenizeRewriteCompareText(result[index + 1] || '');
      return currentTokens.length > 0 && this.isOrderedTokenSubsequence(nextTokens, currentTokens);
    };

    while (result.length > limit) {
      const coveredWordIndex = result.findIndex((item, index) =>
        index < result.length - 1 &&
        this.tokenizeRewriteCompareText(item).length === 1 &&
        isCoveredByNext(index),
      );
      if (coveredWordIndex >= 0) {
        result.splice(coveredWordIndex, 1);
        continue;
      }

      const coveredPhraseIndex = result.findIndex((item, index) =>
        index > 0 &&
        index < result.length - 1 &&
        this.tokenizeRewriteCompareText(item).length > 1 &&
        isCoveredByNext(index),
      );
      if (coveredPhraseIndex >= 0) {
        result.splice(coveredPhraseIndex, 1);
        continue;
      }

      result.splice(Math.max(0, result.length - 2), 1);
    }

    return result;
  }

  private buildConstituencyLinkedPhrases(
    tokens: SpacyToken[],
    sourceText: string,
    nodes: SpacyConstituentSpan[],
  ) {
    if (!nodes.length) return [];

    const sourceKey = this.normalizeLearningUnitTextKey(sourceText);
    const supportedLabels = new Set([
      'NP',
      'VP',
      'PP',
      'ADJP',
      'ADVP',
      'S',
      'SBAR',
      'SQ',
      'SBARQ',
      'SINV',
      'WHNP',
      'WHPP',
      'WHADJP',
      'WHADVP',
      'INTJ',
    ]);
    const result: string[] = [];
    const seen = new Set<string>();
    const sentenceIndexes = [...new Set(nodes.map((node) => node.sentenceIndex))].sort((a, b) => a - b);
    const hasMultipleConstituencySentences = sentenceIndexes.length > 1;

    for (const sentenceIndex of sentenceIndexes) {
      const sentenceNodes = nodes.filter((node) => node.sentenceIndex === sentenceIndex);
      const byId = new Map(sentenceNodes.map((node) => [node.id, node]));
      const childrenByParent = new Map<number, SpacyConstituentSpan[]>();
      const roots: SpacyConstituentSpan[] = [];

      for (const node of sentenceNodes) {
        if (node.parentId === null || !byId.has(node.parentId)) {
          roots.push(node);
          continue;
        }
        const children = childrenByParent.get(node.parentId) || [];
        children.push(node);
        childrenByParent.set(node.parentId, children);
      }

      const pushText = (node: SpacyConstituentSpan) => {
        const text = this.stripBoundaryPunctuation(this.buildSpanText(tokens, node.start, node.end));
        const allowQuestionVerb =
          node.start === node.end &&
          node.labels.includes('VP') &&
          tokens[node.start]?.pos === 'VERB';
        pushValue(text, allowQuestionVerb);
      };
      const pushValue = (
        textValue: string,
        allowQuestionVerb = false,
        allowSourceEquivalent = false,
      ) => {
        const text = this.stripBoundaryPunctuation(textValue);
        const key = this.normalizeLearningUnitTextKey(text);
        if (!key || (!allowSourceEquivalent && key === sourceKey) || seen.has(key)) return;
        if (/^'(?:s|re|ve|ll|d|m|t)\b/i.test(normalizeApostropheVariants(text))) return;
        if (/['’]s$/i.test(text) && this.tokenizeRewriteCompareText(text).length > 1) return;
        if (this.isInvalidContractionFragment(sourceText, text)) return;
        if (!allowQuestionVerb && this.isInvalidQuestionPracticeFragment(sourceText, text)) return;
        seen.add(key);
        result.push(text);
      };

      const subtreeDepthCache = new Map<number, number>();
      const getSubtreeMaxDepth = (node: SpacyConstituentSpan): number => {
        const cached = subtreeDepthCache.get(node.id);
        if (cached !== undefined) return cached;
        const children = childrenByParent.get(node.id) || [];
        const maxDepth = children.length
          ? Math.max(node.depth, ...children.map((child) => getSubtreeMaxDepth(child)))
          : node.depth;
        subtreeDepthCache.set(node.id, maxDepth);
        return maxDepth;
      };

      const pushSiblingNode = (
        node: SpacyConstituentSpan,
        nextSibling?: SpacyConstituentSpan,
      ) => {
        if (this.isContractedWhConstituent(node, tokens)) return;
        if (
          nextSibling &&
          node.labels.includes('NP') &&
          /^'(?:s|re|ve|ll|d|m|t)$/i.test(
            normalizeApostropheVariants(tokens[nextSibling.start]?.text || ''),
          )
        ) {
          return;
        }
        if (
          node.start === node.end &&
          /^(?:my|your|his|her|its|our|their|whose)$/i.test(tokens[node.start]?.text || '')
        ) {
          return;
        }
        if (this.isAtomicQuestionConstituent(node, tokens)) {
          pushText(node);
          return;
        }

        const boundPossessive = this.buildBoundPossessiveText(node, tokens);
        if (boundPossessive) {
          pushValue(boundPossessive, true);
          return;
        }

        const hasSupportedLabel = node.labels.some((label) => supportedLabels.has(label));
        const isPracticeableLeaf =
          node.start === node.end &&
          ['NOUN', 'PROPN', 'PRON', 'VERB', 'AUX', 'ADJ', 'ADV', 'NUM'].includes(
            tokens[node.start]?.pos || '',
          );
        if (!hasSupportedLabel && !isPracticeableLeaf) return;

        pushValue(this.buildSpanText(tokens, node.start, node.end), true);
      };

      const visit = (node: SpacyConstituentSpan, isRoot: boolean) => {
        if (this.isContractedWhConstituent(node, tokens)) return;
        const atomicQuestion = this.isAtomicQuestionConstituent(node, tokens);
        if (atomicQuestion) {
          if (!isRoot) pushText(node);
          return;
        }

        const children = [...(childrenByParent.get(node.id) || [])]
          .sort((a, b) => a.start - b.start || a.end - b.end || a.id - b.id);
        if (!children.length) {
          const hasSupportedLabel = node.labels.some((label) => supportedLabels.has(label));
          if (!isRoot && (hasSupportedLabel || this.isUsefulConstituentLeaf(node, tokens))) pushText(node);
          return;
        }

        const isRootAuxiliaryQuestion =
          isRoot &&
          node.labels.includes('SQ') &&
          tokens[node.start]?.pos === 'AUX' &&
          /[?]$/.test(sourceText.trim());

        const boundPossessive = this.buildBoundPossessiveText(node, tokens);
        if (boundPossessive) {
          const maxChildDepth = Math.max(...children.map((child) => getSubtreeMaxDepth(child)));
          for (const child of children.filter((item) => getSubtreeMaxDepth(item) === maxChildDepth)) {
            visit(child, false);
          }
          pushValue(boundPossessive);
          return;
        }

        const hasSupportedLabel = node.labels.some((label) => supportedLabels.has(label));
        const maxChildDepth = Math.max(...children.map((child) => getSubtreeMaxDepth(child)));
        const deepestChildren = children.filter((child) => getSubtreeMaxDepth(child) === maxChildDepth);
        const deepestChildIds = new Set(deepestChildren.map((child) => child.id));
        const resultSizeBeforeChildren = result.length;
        for (const child of deepestChildren) {
          visit(child, false);
        }
        const remainingSiblings = children.filter((child) => !deepestChildIds.has(child.id));
        for (const sibling of remainingSiblings) {
          const siblingIndex = children.findIndex((child) => child.id === sibling.id);
          pushSiblingNode(sibling, children[siblingIndex + 1]);
        }

        if (isRootAuxiliaryQuestion) {
          const questionFrame = this.stripBoundaryPunctuation(
            this.buildSpanText(tokens, node.start, node.end),
          );
          pushValue(
            `${questionFrame.charAt(0).toLocaleLowerCase()}${questionFrame.slice(1)}`,
            false,
            true,
          );
          return;
        }

        if (!isRoot && hasSupportedLabel && result.length > resultSizeBeforeChildren) {
          pushText(node);
        }

        if (isRoot && hasMultipleConstituencySentences && result.length > resultSizeBeforeChildren) {
          pushValue(
            this.buildSpanText(tokens, node.start, node.end).replace(/[,.?!]+$/g, '').trim(),
            false,
            true,
          );
        }
      };

      for (const root of roots.sort((a, b) => a.start - b.start || a.id - b.id)) {
        visit(root, true);
      }
    }

    return this.trimLinkedPracticePhrases(result, 11);
  }

  private isPrefixStableLightRewrite(sourceTokens: string[], candidateTokens: string[]) {
    if (!candidateTokens.length || !sourceTokens.length) return false;
    if (candidateTokens[0] !== sourceTokens[0]) return false;

    if (candidateTokens.length >= 2 && sourceTokens.length >= 2) {
      return candidateTokens[1] === sourceTokens[1];
    }

    return true;
  }

  private isAllowedLightRewritePart(
    partText: string,
    sourceStrictTokens: string[],
    sourceRewriteTokens: string[],
  ) {
    if (!this.isNaturalFragmentPart(partText)) return false;

    const strictTokens = this.tokenizeShrinkText(partText).filter((token) => /[a-z0-9]/i.test(token));
    const rewriteTokens = this.tokenizeRewriteCompareText(partText);
    if (!rewriteTokens.length || !this.isOrderedTokenSubsequence(sourceRewriteTokens, rewriteTokens)) return false;

    const isSentenceLike = this.isSentenceLikeSplitPart(partText);
    if (!isSentenceLike) {
      return strictTokens.length > 0 && this.isOrderedTokenSubsequence(sourceStrictTokens, strictTokens);
    }

    return this.isPrefixStableLightRewrite(sourceRewriteTokens, rewriteTokens);
  }

  private isInvalidQuantityWhQuestionFragment(sourceText: string, partText: string) {
    const sourceTokens = this.tokenizeRewriteCompareText(sourceText);
    const partTokens = this.tokenizeRewriteCompareText(partText);
    if (sourceTokens.length < 4 || partTokens.length < 2) return false;

    const isQuantityWhQuestion =
      sourceTokens[0] === 'how' &&
      ['many', 'much'].includes(sourceTokens[1]) &&
      /[?]$/.test(sourceText.trim());
    if (!isQuantityWhQuestion) return false;

    const partStartsWithWhQuantity = partTokens[0] === 'how' && partTokens[1] === sourceTokens[1];
    if (partStartsWithWhQuantity) return false;

    const pronounStarters = new Set(['i', 'you', 'he', 'she', 'it', 'we', 'they']);
    const auxiliaryTokens = new Set([
      'am',
      'are',
      'is',
      'was',
      'were',
      'be',
      'have',
      'has',
      'had',
      'do',
      'does',
      'did',
      'can',
      'could',
      'will',
      'would',
      'should',
      'may',
      'might',
      'must',
    ]);

    if (/[?]$/.test(partText.trim())) return true;
    return pronounStarters.has(partTokens[0]) && partTokens.some((token, index) => index > 0 && auxiliaryTokens.has(token));
  }

  private isInvalidQuestionPracticeFragment(sourceText: string, partText: string) {
    if (!/[?]$/.test(sourceText.trim())) return false;
    if (/[.?!]$/.test(partText.trim())) return true;

    const tokens = this.tokenizeRewriteCompareText(partText);
    if (!tokens.length) return true;
    const auxiliaries = new Set([
      'am',
      'are',
      'is',
      'was',
      'were',
      'have',
      'has',
      'had',
      'do',
      'does',
      'did',
      'can',
      'could',
      'will',
      'would',
      'should',
      'may',
      'might',
      'must',
    ]);
    const pronouns = new Set(['i', 'you', 'he', 'she', 'it', 'we', 'they']);

    if (auxiliaries.has(tokens[0]) && tokens.length < 3) return true;
    if (pronouns.has(tokens[0]) && tokens.some((token, index) => index > 0 && auxiliaries.has(token))) return true;
    return false;
  }

  private isInvalidContractionFragment(sourceText: string, partText: string) {
    const normalizedPart = normalizeApostropheVariants(partText).trim();
    if (/^'(?:s|re|ve|ll|d|m|t)\b/i.test(normalizedPart)) return true;

    const normalizedSource = normalizeApostropheVariants(sourceText).trim();
    const contractionMatch = normalizedSource.match(/^(what|who|where|how|he|she|it|that|there)'s\b/i);
    if (!contractionMatch) return false;

    return this.normalizeLearningUnitTextKey(partText) === contractionMatch[1].toLowerCase();
  }

  private extractValidatedPipeParts(sourceText: string, splitText: string) {
    const normalizedSource = this.normalizeSplitCompareText(sourceText);
    if (!normalizedSource) return [];
    const sourceTokens = this.tokenizeShrinkText(sourceText);
    const sourceStrictLexicalTokens = sourceTokens.filter((token) => /[a-z0-9]/i.test(token));
    const sourceRewriteTokens = this.tokenizeRewriteCompareText(sourceText);

    const seen = new Set<string>();

    return splitText
      .split('|')
      .map((item) => item.trim())
      .filter(Boolean)
      .filter((item) => {
        const normalizedPart = this.normalizeSplitCompareText(item);
        if (!normalizedPart || normalizedPart === normalizedSource || seen.has(normalizedPart)) return false;

        const partTokens = this.tokenizeShrinkText(item);
        const sentenceLike = this.isSentenceLikeSplitPart(item);
        if (!sentenceLike && this.hasWeakTailModifier(item)) return false;
        if (this.isInvalidContractionFragment(sourceText, item)) return false;
        if (this.isInvalidQuantityWhQuestionFragment(sourceText, item)) return false;
        if (this.isInvalidQuestionPracticeFragment(sourceText, item)) return false;

        const strictMatch = this.isOrderedTokenSubsequence(sourceTokens, partTokens);
        const relaxedMatch = this.isAllowedLightRewritePart(
          item,
          sourceStrictLexicalTokens,
          sourceRewriteTokens,
        );

        if (!strictMatch && !relaxedMatch) return false;

        seen.add(normalizedPart);
        return true;
      })
      .slice(0, 10);
  }

  private extractPoliteQuestionObjectPhrases(sourceText: string) {
    const text = normalizeSurfaceText(normalizeApostropheVariants(sourceText)).trim();
    const match = text.match(/^(?:would\s+you\s+like|do\s+you\s+want)\s+(.+?)\s*[?!.]*$/i);
    if (!match) return [];

    const objectPhrase = this.stripTrailingWeakWords(match[1]);
    if (!objectPhrase) return [];

    const candidates = [
      this.stripLeadingDeterminers(objectPhrase),
      objectPhrase,
    ];
    const seen = new Set<string>();

    return candidates
      .map((item) => this.stripBoundaryPunctuation(item))
      .filter((item) => item && this.isNaturalFragmentPart(item))
      .filter((item) => {
        const key = this.normalizeLearningUnitTextKey(item);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  private extractQuantityWhQuestionPhrases(sourceText: string) {
    const text = normalizeSurfaceText(normalizeApostropheVariants(sourceText)).trim();
    const match = text.match(/^how\s+(many|much)\s+(.+?)\s+(?:do|does|did|can|could|would|will|should|are|is|am|was|were|have|has|had)\b/i);
    if (!match) return [];

    const quantityWord = match[1];
    const objectPhrase = this.stripTrailingWeakWords(match[2]);
    if (!objectPhrase) return [];

    const candidates = [
      this.stripLeadingDeterminers(objectPhrase),
      `How ${quantityWord} ${objectPhrase}`,
    ];
    const seen = new Set<string>();

    return candidates
      .map((item) => this.stripBoundaryPunctuation(item))
      .filter((item) => item && this.isNaturalFragmentPart(item))
      .filter((item) => {
        const key = this.normalizeLearningUnitTextKey(item);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  private buildBatchSplitSpacyHintsFromPayload(sourceText: string, payload: unknown): BatchSplitSpacyHints {
    const tokens = this.parseSpacyTokens(payload);
    if (!tokens.length) return this.emptyBatchSplitSpacyHints();

    const constituentSpans = this.parseConstituentSpans(payload, tokens.length);
    const structuralPhrases = this.buildConstituencyLinkedPhrases(tokens, sourceText, constituentSpans);

    return {
      leadPhrases: [],
      phraseCandidates: structuralPhrases,
      structuralPhrases,
    };
  }

  private async buildBatchSplitSpacyHints(englishTexts: string[]) {
    const hints = englishTexts.map(() => this.emptyBatchSplitSpacyHints());

    await this.runWithConcurrency(englishTexts, 4, async (englishText, index) => {
      try {
        const payload = await this.callSpacyAnalyze(englishText);
        hints[index] = this.buildBatchSplitSpacyHintsFromPayload(englishText, payload);
      } catch {
        hints[index] = this.emptyBatchSplitSpacyHints();
      }
    });

    return hints;
  }

  private ensurePoliteQuestionObjectLead(sourceText: string, parts: string[]) {
    const objectPhrases = [
      ...this.extractPoliteQuestionObjectPhrases(sourceText),
      ...this.extractQuantityWhQuestionPhrases(sourceText),
    ];
    if (!objectPhrases.length) return parts;

    const existingKeys = new Set(parts.map((item) => this.normalizeLearningUnitTextKey(item)));
    const missingPhrases = objectPhrases.filter((item) => !existingKeys.has(this.normalizeLearningUnitTextKey(item)));
    if (!missingPhrases.length) return parts;

    return [...missingPhrases, ...parts];
  }

  private buildLearningUnitsFromParts(sentenceText: string, parts: string[], source: string): SentenceLearningUnit[] {
    const text = sentenceText.trim();
    if (!text) return [];
    const sentenceKey = this.normalizeLearningUnitTextKey(text);
    const normalizedParts: string[] = [];

    for (const rawPart of parts) {
      const partText = trimString(rawPart);
      if (!partText) continue;

      if (this.isCliticToken(partText)) {
        if (normalizedParts.length) {
          normalizedParts[normalizedParts.length - 1] = `${normalizedParts[normalizedParts.length - 1]}${partText}`;
        }
        continue;
      }

      normalizedParts.push(partText);
    }

    const units: SentenceLearningUnit[] = normalizedParts.map((partText, index) => ({
      id: `u${index + 1}`,
      stage: partText.split(/\s+/).filter(Boolean).length > 1 ? 'phrase' : 'word',
      text: partText,
      order: index + 1,
      source: this.normalizeLearningUnitTextKey(partText) === sentenceKey ? 'question_frame' : source,
    }));

    units.push({
      id: `u${units.length + 1}`,
      stage: 'sentence',
      text,
      order: units.length + 1,
      source: 'sentence',
    });

    return this.normalizeLearningUnits(units, '', text).filter(
      (unit) => unit.stage === 'word' || unit.stage === 'phrase' || unit.stage === 'sentence',
    );
  }

  private buildLearningUnitsFromConstituency(englishText: string, spacyHints?: BatchSplitSpacyHints): SentenceLearningUnit[] {
    const sentenceText = englishText.trim();
    if (!sentenceText) return [];

    return this.buildLearningUnitsFromParts(
      sentenceText,
      spacyHints?.structuralPhrases || [],
      'constituency_tree',
    );
  }

  private buildSimpleFallbackLearningUnits(englishText: string): SentenceLearningUnit[] {
    const text = englishText.trim();
    if (!text) return [];
    const words = text.match(/\S+/g) || [];
    const wordUnits = words.map((word, index) => ({
      id: `u${index + 1}`,
      stage: 'word' as const,
      text: word,
      order: index + 1,
      source: 'fallback_rule',
    }));
    return this.normalizeLearningUnits(
      [
        ...wordUnits,
        {
          id: `u${wordUnits.length + 1}`,
          stage: 'sentence',
          text,
          order: wordUnits.length + 1,
          source: 'sentence',
        },
      ],
      '',
      text,
    );
  }

  private toBatchSplitPreviewUnits(learningUnits: SentenceLearningUnit[]): BatchSplitPreviewUnit[] {
    return learningUnits
      .filter((unit) => unit.stage !== 'sentence')
      .map((unit) => ({
        en: unit.text,
        type: unit.stage === 'word' ? 'WORD' : 'CLAUSE',
        typeName: unit.stage === 'word' ? '单词' : '短语',
      }));
  }

  private buildBatchSplitItemFromLearningUnits(englishText: string, learningUnits: SentenceLearningUnit[]) {
    return {
      englishText,
      splitUnits: this.toBatchSplitPreviewUnits(learningUnits),
      learningUnits: learningUnits.map((unit) => ({
        id: unit.id,
        stage: unit.stage,
        text: unit.text,
        order: unit.order,
      })),
    };
  }

  private buildMergedSentenceSegmentUnits(segmentText: string, segmentResult?: { learningUnits?: Array<{ stage: string; text: string; order: number }> }) {
    const rawUnits =
      segmentResult?.learningUnits
        ?.filter((unit) => unit.stage !== 'sentence')
        .map((unit) => ({
          id: `merged-${randomUUID()}`,
          stage: unit.stage === 'word' ? 'word' : 'phrase',
          text: unit.text.trim(),
          order: unit.order,
          source: 'merged_constituency_tree',
        } satisfies SentenceLearningUnit))
        .filter((unit) => unit.text) || [];

    const segmentPhrase = this.stripBoundaryPunctuation(segmentText);
    const segmentKey = this.normalizeLearningUnitTextKey(segmentPhrase);
    const hasSegmentRoot = rawUnits.some(
      (unit) => this.normalizeLearningUnitTextKey(unit.text) === segmentKey,
    );
    if (segmentPhrase && !hasSegmentRoot) {
      rawUnits.push({
        id: `merged-${randomUUID()}`,
        stage: 'phrase',
        text: segmentPhrase,
        order: rawUnits.length + 1,
        source: 'merged_segment_root',
      });
    }

    return rawUnits.map((unit, index) => ({
      ...unit,
      order: index + 1,
    }));
  }

  private buildBatchSplitResult(englishTexts: string[], spacyHints: BatchSplitSpacyHints[] = []) {
    return englishTexts.map((englishText, idx) => {
      const sentenceText = englishText.trim();
      const learningUnits = this.buildLearningUnitsFromConstituency(sentenceText, spacyHints[idx]);

      return {
        englishText: sentenceText,
        splitUnits: this.toBatchSplitPreviewUnits(learningUnits),
        learningUnits: learningUnits.map((unit) => ({
          id: unit.id,
          stage: unit.stage,
          text: unit.text,
          order: unit.order,
        })),
      };
    });
  }

  private async requestModelJson(
    systemPrompt: string,
    userPrompt: string,
    options: RequestModelJsonOptions = {},
  ) {
    let content = '';
    const timeoutMs = Math.max(1000, options.timeoutMs ?? env.openaiTimeoutMs ?? 360000);
    const temperature = Number.isFinite(options.temperature) ? options.temperature : 1;
    const topP = Number.isFinite(options.topP) ? options.topP : 1;
    const maxTokens = Math.max(512, options.maxTokens ?? 4096);

    try {
      const completion = await getClient().chat.completions.create({
        model: env.openaiModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        thinking: { type: 'disabled' },
        frequency_penalty: 0,
        max_tokens: maxTokens,
        presence_penalty: 0,
        response_format: { type: 'json_object' },
        temperature,
        top_p: topP,
        stream: false,
      } as any, {
        timeout: timeoutMs,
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

  private async persistGeneratedCoverToCos(imageUrl: string, coursePublicId?: string) {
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
    const extension = this.extensionByContentType(contentType);

    if (coursePublicId) {
      return this.storageService.putCourseCover(coursePublicId, buffer, `cover${extension}`, contentType);
    }

    const key = `course-covers/draft/${randomUUID()}${extension}`;

    await this.storageService.putObject(key, buffer, contentType);
    const url = this.storageService.getPublicObjectUrl(key);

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

  private extractConstituentArray(payload: unknown): unknown[] {
    if (!isRecord(payload)) return [];

    const constituency = isRecord(payload.constituency) ? payload.constituency : undefined;
    if (constituency && Array.isArray(constituency.sentences)) {
      return constituency.sentences.flatMap((sentence) =>
        isRecord(sentence) && Array.isArray(sentence.constituents) ? sentence.constituents : [],
      );
    }

    if (Array.isArray(payload.constituents)) return payload.constituents;
    return [];
  }

  private extractConstituentSentenceArrays(payload: unknown): unknown[][] {
    if (!isRecord(payload)) return [];
    const constituency = isRecord(payload.constituency) ? payload.constituency : undefined;
    if (!constituency || !Array.isArray(constituency.sentences)) return [];

    return constituency.sentences.map((sentence) =>
      isRecord(sentence) && Array.isArray(sentence.constituents) ? sentence.constituents : [],
    );
  }

  private extractParseStrings(payload: unknown): string[] {
    const values: string[] = [];
    const pushValue = (value: unknown) => {
      const text = trimString(value);
      if (text) values.push(text);
    };

    if (!isRecord(payload)) return values;

    pushValue(payload.parse_string);
    pushValue(payload.parseString);

    const nestedRecords = [payload.doc, payload.data, payload.spacy, payload.constituency].filter(isRecord);
    for (const record of nestedRecords) {
      pushValue(record.parse_string);
      pushValue(record.parseString);
    }

    const constituency = isRecord(payload.constituency) ? payload.constituency : undefined;
    if (constituency && Array.isArray(constituency.sentences)) {
      for (const sentence of constituency.sentences) {
        if (!isRecord(sentence)) continue;
        pushValue(sentence.parse_string);
        pushValue(sentence.parseString);
      }
    }

    return values;
  }

  private parseParseString(value: string): ParseStringNode | null {
    const tokens = value.match(/\(|\)|[^\s()]+/g) || [];
    if (!tokens.length) return null;

    let cursor = 0;
    const readNode = (): ParseStringNode | null => {
      if (tokens[cursor] !== '(') return null;
      cursor += 1;

      const label = tokens[cursor];
      if (!label || label === '(' || label === ')') return null;
      cursor += 1;

      const children: ParseStringNode[] = [];
      const leaves: ParseStringLeaf[] = [];

      while (cursor < tokens.length && tokens[cursor] !== ')') {
        if (tokens[cursor] === '(') {
          const childStart = cursor;
          const child = readNode();
          if (!child) {
            cursor = childStart;
            return null;
          }
          children.push(child);
          leaves.push(...child.leaves);
          continue;
        }

        const word = tokens[cursor];
        cursor += 1;
        if (word) leaves.push({ tag: label, text: word });
      }

      if (tokens[cursor] !== ')') return null;
      cursor += 1;

      return { label, children, leaves };
    };

    const root = readNode();
    return root && cursor === tokens.length ? root : null;
  }

  private joinParseStringLeaves(leaves: ParseStringLeaf[]) {
    const parts: string[] = [];

    for (const leaf of leaves) {
      if (!leaf.text) continue;
      if (!parts.length) {
        parts.push(leaf.text);
        continue;
      }

      if (this.isCliticToken(leaf.text) || /^[.,!?;:)\]'"-]+$/.test(leaf.text)) {
        parts[parts.length - 1] = `${parts[parts.length - 1]}${leaf.text}`;
        continue;
      }

      parts.push(leaf.text);
    }

    return parts.join(' ').trim();
  }

  private extractOrderedParseStringPhrases(node: ParseStringNode): Array<{ label: string; text: string; nounTexts: string[] }> {
    const phraseLabels = new Set([
      'NP',
      'VP',
      'PP',
      'ADJP',
      'ADVP',
      'SBAR',
      'PRT',
      'QP',
      'WHNP',
      'WHPP',
      'WHADJP',
      'WHADVP',
      'CONJP',
      'INTJ',
      'NAC',
      'NX',
      'RRC',
      'UCP',
    ]);
    const nounTags = new Set(['NN', 'NNS', 'NNP', 'NNPS']);
    const result: Array<{ label: string; text: string; nounTexts: string[] }> = [];

    const collectNounTexts = (leaves: ParseStringLeaf[]) => {
      const groups: string[] = [];
      let current: ParseStringLeaf[] = [];

      for (let index = 0; index < leaves.length; index += 1) {
        const leaf = leaves[index];
        if (nounTags.has(leaf.tag)) {
          current.push(leaf);
          const nextLeaf = leaves[index + 1];
          if (nextLeaf && this.isCliticToken(nextLeaf.text)) {
            current.push(nextLeaf);
            index += 1;
          }
          continue;
        }
        if (current.length) {
          groups.push(this.joinParseStringLeaves(current));
          current = [];
        }
      }

      if (current.length) groups.push(this.joinParseStringLeaves(current));
      return groups;
    };

    const visit = (current: ParseStringNode) => {
      for (const child of current.children) visit(child);

      if (!phraseLabels.has(current.label)) return;

      const text = this.joinParseStringLeaves(current.leaves);
      if (!text) return;

      result.push({
        label: current.label,
        text,
        nounTexts: collectNounTexts(current.leaves).filter((item) => !this.isCliticToken(item)),
      });
    };

    visit(node);
    return result;
  }

  private buildParseStringLearningUnits(englishText: string, payload: unknown): SentenceLearningUnit[] {
    const sentenceText = englishText.trim();
    if (!sentenceText) return [];

    const parts: string[] = [];
    for (const parseString of this.extractParseStrings(payload)) {
      const tree = this.parseParseString(parseString);
      if (!tree) continue;

      for (const phrase of this.extractOrderedParseStringPhrases(tree)) {
        parts.push(...phrase.nounTexts, phrase.text);
      }
    }

    return this.buildLearningUnitsFromParts(sentenceText, parts, 'parse_string');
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

  private parseConstituentSpans(payload: unknown, tokenSize: number): SpacyConstituentSpan[] {
    const spans: SpacyConstituentSpan[] = [];

    for (const [sentenceIndex, items] of this.extractConstituentSentenceArrays(payload).entries()) {
      for (const item of items) {
        if (!isRecord(item) || !Array.isArray(item.labels)) continue;
        const labels = item.labels.map((label) => trimString(label)).filter(Boolean);
        const rawStart = item.token_start ?? item.start;
        const rawEnd = item.token_end ?? item.end;
        const rawId = item.id;
        const rawParentId = item.parent_id ?? item.parentId;
        if (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd) || !Number.isInteger(rawId)) continue;

        const start = Number(rawStart);
        const end = Number(rawEnd) - 1;
        if (start < 0 || end < start || end >= tokenSize) continue;

        spans.push({
          id: Number(rawId),
          parentId: Number.isInteger(rawParentId) ? Number(rawParentId) : null,
          sentenceIndex,
          start,
          end,
          role: labels[0] ? `constituency_${labels[0].toLowerCase()}` : 'constituency_leaf',
          labels,
          depth: Number.isInteger(item.depth) ? Number(item.depth) : 0,
        });
      }
    }

    return spans;
  }

  private findSmallestConstituentSpan(
    spans: SpacyConstituentSpan[],
    anchorIndex: number,
    labels: string[],
    sentenceStart: number,
    sentenceEnd: number,
  ) {
    const allowedLabels = new Set(labels);
    return [...spans]
      .filter((span) =>
        span.start >= sentenceStart &&
        span.end <= sentenceEnd &&
        span.start <= anchorIndex &&
        span.end >= anchorIndex &&
        span.labels.some((label) => allowedLabels.has(label)),
      )
      .sort((a, b) => {
        const lengthDiff = (a.end - a.start) - (b.end - b.start);
        if (lengthDiff !== 0) return lengthDiff;
        return b.depth - a.depth;
      })[0];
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
        }
        continue;
      }

      mergedRows.push({
        word,
        pos: token.pos,
        tag: token.tag,
        entType: token.entType,
      });
    }

    for (const item of mergedRows) {
      const key = normalizeApostropheVariants(item.word).toLowerCase();
      if (!key || deduped.has(key)) continue;
      deduped.set(key, item);
    }

    return Array.from(deduped.values());
  }

  private splitTokenSentenceSpans(tokens: SpacyToken[]) {
    const spans: Array<{ start: number; end: number }> = [];
    let start = 0;

    for (let i = 0; i < tokens.length; i += 1) {
      if (!tokens[i].isPunct || !/[.?!]/.test(tokens[i].text)) continue;
      if (start <= i) spans.push({ start, end: i });
      start = i + 1;
    }

    if (start < tokens.length) spans.push({ start, end: tokens.length - 1 });
    return spans.filter((span) => tokens.slice(span.start, span.end + 1).some((token) => !token.isPunct));
  }

  private expandGrammarTokenSpan(tokens: SpacyToken[], index: number, sentenceStart: number, sentenceEnd: number) {
    let start = index;
    let end = index;
    const leftModifierDeps = new Set(['det', 'amod', 'compound', 'nummod', 'poss', 'advmod', 'neg']);

    while (start - 1 >= sentenceStart) {
      const prev = tokens[start - 1];
      if (prev.isPunct) break;
      if (prev.headIndex === index && prev.dep && leftModifierDeps.has(prev.dep)) {
        start -= 1;
        continue;
      }
      break;
    }

    while (end + 1 <= sentenceEnd) {
      const next = tokens[end + 1];
      if (next.isPunct) break;
      if (
        next.headIndex === index &&
        next.dep &&
        ['compound', 'amod', 'conj', 'cc', 'prep', 'pobj'].includes(next.dep)
      ) {
        end += 1;
        continue;
      }
      if (tokens[end].dep === 'cc' && ['NOUN', 'PROPN', 'PRON'].includes(next.pos || '')) {
        end += 1;
        continue;
      }
      break;
    }

    return { start, end };
  }

  private buildSpacyGrammarUnits(tokens: SpacyToken[]): SentenceGrammarUnit[] {
    const units: Array<SentenceGrammarUnit & { startIndex: number }> = [];
    const seen = new Set<string>();

    const pushUnit = (
      role: GrammarUnitRole,
      text: string,
      startIndex: number,
      explanation: string,
    ) => {
      const normalized = this.normalizeLearningUnitTextKey(text);
      if (!normalized) return;
      const key = `${role}:${normalized}:${startIndex}`;
      if (seen.has(key)) return;
      seen.add(key);
      units.push({
        id: `g${units.length + 1}`,
        role,
        text,
        chineseText: '',
        explanation,
        order: units.length + 1,
        startIndex,
      });
    };

    for (const sentenceSpan of this.splitTokenSentenceSpans(tokens)) {
      let sentenceUnitCount = 0;
      const sentenceTokens = tokens.slice(sentenceSpan.start, sentenceSpan.end + 1);

      for (let offset = 0; offset < sentenceTokens.length; offset += 1) {
        const index = sentenceSpan.start + offset;
        const token = tokens[index];
        if (token.isPunct || !token.dep) continue;

        if (['nsubj', 'nsubjpass', 'expl'].includes(token.dep)) {
          pushUnit('subject', this.buildSpanText(tokens, index, index), index, '说明句子谈论的对象。');
          sentenceUnitCount += 1;
          continue;
        }

        if (token.dep === 'ROOT' && ['VERB', 'AUX'].includes(token.pos || '')) {
          pushUnit('predicate', this.buildSpanText(tokens, index, index), index, '说明主语的动作、状态或判断。');
          sentenceUnitCount += 1;
          continue;
        }

        if (['dobj', 'obj', 'pobj'].includes(token.dep)) {
          const span = this.expandGrammarTokenSpan(tokens, index, sentenceSpan.start, sentenceSpan.end);
          pushUnit('object', this.buildSpanText(tokens, span.start, span.end), span.start, '说明动作涉及的对象。');
          sentenceUnitCount += 1;
          continue;
        }

        if (['attr', 'acomp'].includes(token.dep)) {
          const span = this.expandGrammarTokenSpan(tokens, index, sentenceSpan.start, sentenceSpan.end);
          pushUnit('predicative', this.buildSpanText(tokens, span.start, span.end), span.start, '说明主语的身份、性质或状态。');
          sentenceUnitCount += 1;
        }
      }

      if (sentenceUnitCount === 0) {
        const sentenceText = this.buildSpanText(tokens, sentenceSpan.start, sentenceSpan.end);
        pushUnit('clause', sentenceText, sentenceSpan.start, '这是一个完整或固定的句子表达。');
      }
    }

    return this.normalizeGrammarUnits(
      units
        .sort((a, b) => a.startIndex - b.startIndex || a.order - b.order)
        .map(({ startIndex: _startIndex, ...unit }) => unit),
    );
  }

  private getSentenceTextFromResult(result: SentenceAiResult) {
    return result.learningUnits.find((unit) => unit.stage === 'sentence')?.text || '';
  }

  private grammarUnitBelongsToSegment(unit: SentenceGrammarUnit, segmentText: string) {
    const unitKey = this.normalizeLearningUnitTextKey(unit.text);
    const segmentKey = this.normalizeLearningUnitTextKey(segmentText);
    if (!unitKey || !segmentKey) return false;
    return segmentKey.includes(unitKey) || unitKey.includes(segmentKey);
  }

  private ensureGrammarUnitsCoverSurfaceSentences(
    sourceText: string,
    generated: SentenceGrammarUnit[],
    fallback: SentenceGrammarUnit[],
  ) {
    const text = sourceText.trim();
    if (!text) return this.normalizeGrammarUnits(generated);

    const result = [...generated];
    const seen = new Set(result.map((unit) => `${unit.role}:${this.normalizeLearningUnitTextKey(unit.text)}`));

    for (const segment of this.splitEnglishTextToSurfaceSentences(text)) {
      const hasGeneratedCoverage = result.some((unit) => this.grammarUnitBelongsToSegment(unit, segment));
      if (hasGeneratedCoverage) continue;

      const fallbackUnits = fallback.filter((unit) => this.grammarUnitBelongsToSegment(unit, segment));
      if (fallbackUnits.length) {
        for (const unit of fallbackUnits) {
          const key = `${unit.role}:${this.normalizeLearningUnitTextKey(unit.text)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          result.push(unit);
        }
        continue;
      }

      const key = `clause:${this.normalizeLearningUnitTextKey(segment)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({
        id: `g${result.length + 1}`,
        role: 'clause',
        text: segment,
        chineseText: '',
        explanation: '这是一个独立的自然句，需要单独理解它的句子结构。',
        order: result.length + 1,
      });
    }

    return this.normalizeGrammarUnits(result);
  }

  private collapseGrammarPhraseWords(text: string) {
    return normalizeSurfaceText(normalizeApostropheVariants(text))
      .split(/\s+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  private removeModifierWordsFromPhrase(phraseText: string, modifierTexts: string[]) {
    const baseWords = this.collapseGrammarPhraseWords(phraseText);
    if (!baseWords.length) return '';

    const words = [...baseWords];

    for (const modifierText of modifierTexts) {
      const modifierWords = this.collapseGrammarPhraseWords(modifierText);
      if (!modifierWords.length || modifierWords.length >= words.length) continue;

      for (let start = 0; start <= words.length - modifierWords.length; start += 1) {
        const matched = modifierWords.every((word, offset) => words[start + offset] === word);
        if (!matched) continue;
        words.splice(start, modifierWords.length);
        break;
      }
    }

    const reduced = normalizeSurfaceText(words.join(' '));
    return reduced && reduced !== normalizeSurfaceText(phraseText) ? reduced : '';
  }

  private buildGrammarDerivedCorePhrase(
    mainUnit: SentenceGrammarUnit | undefined,
    grammarUnits: SentenceGrammarUnit[],
    allowedRoles: GrammarUnitRole[],
  ) {
    if (!mainUnit?.text) return '';

    const modifierTexts = grammarUnits
      .filter((unit) => allowedRoles.includes(unit.role))
      .filter((unit) => unit.id !== mainUnit.id)
      .filter((unit) => this.normalizeLearningUnitTextKey(mainUnit.text).includes(this.normalizeLearningUnitTextKey(unit.text)))
      .map((unit) => unit.text);

    return this.removeModifierWordsFromPhrase(mainUnit.text, modifierTexts);
  }

  private createSkeletonUnitText(parts: Array<{ text: string; order: number }>) {
    return normalizeSurfaceText(
      parts
        .filter((item) => trimString(item.text))
        .sort((a, b) => a.order - b.order)
        .map((item) => item.text)
        .join(' '),
    );
  }

  private isQuestionSentenceText(sourceText: string) {
    return /[?]\s*$/.test(sourceText.trim());
  }

  private buildSkeletonLearningUnitsFromGrammarUnits(
    sourceText: string,
    grammarUnits: SentenceGrammarUnit[],
    wordMeta: WordMetaItem[] = [],
  ): SentenceLearningUnit[] {
    const text = sourceText.trim();
    if (!text || !grammarUnits.length) return [];
    if (this.isAtomicNaturalInput(text)) return [];
    if (this.splitEnglishTextToSurfaceSentences(text).length > 1) return [];

    const units = this.normalizeGrammarUnits(grammarUnits);
    const byRole = (role: GrammarUnitRole) => units.filter((unit) => unit.role === role);
    const firstByRole = (role: GrammarUnitRole) => byRole(role)[0];

    const fixedExpression = firstByRole('fixedExpression');
    const subject = firstByRole('subject') || firstByRole('omittedSubject');
    const predicate = firstByRole('predicate');
    const object = firstByRole('object');
    const predicative = firstByRole('predicative');
    const complement = firstByRole('complement');

    if (!fixedExpression && !predicate) return [];

    const isQuestion = this.isQuestionSentenceText(text);
    const isThereBe =
      subject?.text &&
      /^there$/i.test(normalizeApostropheVariants(subject.text).trim()) &&
      predicate?.text &&
      /^(?:is|are|was|were|be|been|being)$/i.test(normalizeApostropheVariants(predicate.text).trim());

    const objectCore =
      this.buildGrammarDerivedCorePhrase(object, units, ['attributive', 'appositive']) || object?.text || '';
    const predicativeCore =
      this.buildGrammarDerivedCorePhrase(predicative, units, ['attributive', 'appositive', 'adverbial']) ||
      predicative?.text ||
      '';

    const coreParts: Array<{ text: string; order: number }> = [];
    const consumedOrders = new Set<number>();

    const pushCore = (unit: SentenceGrammarUnit | undefined, textOverride?: string) => {
      const textValue = normalizeSurfaceText(textOverride || unit?.text || '');
      if (!unit || !textValue) return;
      coreParts.push({ text: textValue, order: unit.order });
      consumedOrders.add(unit.order);
    };

    if (fixedExpression && !isQuestion) {
      pushCore(fixedExpression);
    } else {
      pushCore(subject);
      pushCore(predicate);

      if (isThereBe && object) {
        pushCore(object, objectCore);
      } else if (predicative) {
        pushCore(predicative, predicativeCore);
      } else if (object) {
        pushCore(object, objectCore);
      } else if (complement) {
        pushCore(complement);
      }
    }

    const initialCoreText = this.createSkeletonUnitText(coreParts);
    if (!initialCoreText) return [];

    const progressiveParts: string[] = [initialCoreText];

    const maybePushProgressive = (value: string) => {
      const normalized = normalizeSurfaceText(value);
      if (!normalized) return;
      if (progressiveParts[progressiveParts.length - 1] === normalized) return;
      progressiveParts.push(normalized);
    };

    const fullCoreText = this.createSkeletonUnitText(
      coreParts.map((part) => {
        const matchedUnit = units.find((unit) => unit.order === part.order);
        return { text: matchedUnit?.text || part.text, order: part.order };
      }),
    );
    maybePushProgressive(fullCoreText);

    const trailingUnits = units.filter((unit) => {
      if (consumedOrders.has(unit.order)) return false;
      if (fixedExpression && ['subject', 'predicate', 'object', 'predicative', 'complement'].includes(unit.role)) return false;
      if ((object || predicative) && ['attributive', 'appositive'].includes(unit.role)) return false;
      if (isQuestion && ['subject', 'predicate', 'object', 'predicative', 'complement'].includes(unit.role)) return false;
      return true;
    });

    let currentFragments = coreParts.map((item) => ({ ...item }));
    for (const unit of trailingUnits) {
      currentFragments = [...currentFragments, { text: unit.text, order: unit.order }];
      maybePushProgressive(this.createSkeletonUnitText(currentFragments));
    }

    const sentenceUnit: SentenceLearningUnit = {
      id: `u${progressiveParts.length + 1}`,
      stage: 'sentence',
      text,
      order: progressiveParts.length + 1,
      source: 'sentence',
    };

    const normalizedUnits = this.normalizeLearningUnits(
      progressiveParts.map((partText, index) => ({
        id: `u${index + 1}`,
        stage: partText.split(/\s+/).filter(Boolean).length > 1 ? 'phrase' : 'word',
        text: partText,
        order: index + 1,
        source: 'grammar_skeleton_rule',
      })),
      '',
      text,
    );

    const withWordMeta = this.hydrateLearningUnitsFromWordMeta(
      normalizedUnits.length ? normalizedUnits : [sentenceUnit],
      wordMeta,
    );

    return withWordMeta.filter((unit) => unit.stage === 'word' || unit.stage === 'phrase' || unit.stage === 'sentence');
  }

  private isReliableSkeletonLearningUnits(sourceText: string, units: SentenceLearningUnit[]) {
    const intermediates = units.filter((unit) => unit.stage !== 'sentence');
    if (!intermediates.length) return false;

    const sourceTokens = this.extractBatchSplitCoverageTokens(sourceText);
    if (!sourceTokens.length) return false;

    const firstTokens = this.extractBatchSplitCoverageTokens(intermediates[0].text);
    if (!firstTokens.length) return false;

    const weakSingleWords = new Set([
      'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
      'do', 'does', 'did', 'to', 'of', 'and', 'or', 'but', 'if', 'that',
      'can', 'could', 'will', 'would', 'should', 'may', 'might', 'must',
      'i', 'you', 'he', 'she', 'it', 'we', 'they', 'there',
    ]);
    if (firstTokens.length === 1 && weakSingleWords.has(firstTokens[0])) return false;

    for (const unit of intermediates) {
      const unitTokens = this.extractBatchSplitCoverageTokens(unit.text);
      if (!unitTokens.length) return false;
      if (unitTokens.some((token) => this.isCliticToken(token))) return false;
      if (!unitTokens.every((token) => sourceTokens.includes(token))) return false;
    }

    for (let index = 1; index < intermediates.length; index += 1) {
      const previous = this.extractBatchSplitCoverageTokens(intermediates[index - 1].text);
      const current = this.extractBatchSplitCoverageTokens(intermediates[index].text);
      if (current.length <= previous.length) return false;
      if (!this.tokenSequenceOccursInOrder(current, previous)) return false;
    }

    const longestIntermediate = intermediates[intermediates.length - 1];
    if (this.normalizeLearningUnitTextKey(longestIntermediate.text) === this.normalizeLearningUnitTextKey(sourceText)) {
      return false;
    }

    return true;
  }

  private buildPhraseSpanLookup(tokens: SpacyToken[]) {
    const lookup = new Map<string, PhraseSpanCandidate[]>();
    const maxLexicalTokens = 8;

    for (let start = 0; start < tokens.length; start += 1) {
      if (tokens[start].isPunct) continue;
      let lexicalCount = 0;
      for (let end = start; end < tokens.length; end += 1) {
        if (!tokens[end].isPunct) lexicalCount += 1;
        if (lexicalCount > maxLexicalTokens) break;
        if (lexicalCount < 2) continue;

        const text = this.buildSpanText(tokens, start, end);
        const key = this.normalizeLearningUnitTextKey(text);
        if (!key) continue;
        const existing = lookup.get(key) || [];
        existing.push({
          start,
          end,
          text,
          lexicalCount,
        });
        lookup.set(key, existing);
      }
    }

    return lookup;
  }

  private toPhraseUnit(span: PhraseSpanCandidate, source: string, index: number): SentenceLearningUnit {
    return {
      id: `u${index + 1}`,
      stage: 'phrase',
      text: span.text,
      order: index + 1,
      source,
      ...(span.role ? { role: span.role } : {}),
    };
  }

  private resolveAiPhraseSpans(tokens: SpacyToken[], aiPhrases: string[]): PhraseSpanCandidate[] {
    if (!aiPhrases.length) return [];
    const spanLookup = this.buildPhraseSpanLookup(tokens);
    const mappedCandidates: PhraseSpanCandidate[] = [];
    const byCanonical = new Map<string, PhraseSpanCandidate>();

    for (const phrase of aiPhrases) {
      const key = this.normalizeLearningUnitTextKey(phrase);
      if (!key) continue;
      const candidates = spanLookup.get(key);
      if (!candidates?.length) continue;
      const selected = [...candidates].sort((a, b) => {
        const lexicalDiff = b.lexicalCount - a.lexicalCount;
        if (lexicalDiff !== 0) return lexicalDiff;
        return a.start - b.start;
      })[0];
      const prev = byCanonical.get(key);
      if (!prev) {
        byCanonical.set(key, selected);
        continue;
      }
      const replace =
        selected.lexicalCount > prev.lexicalCount ||
        (selected.lexicalCount === prev.lexicalCount && selected.start < prev.start);
      if (replace) byCanonical.set(key, selected);
    }

    mappedCandidates.push(...byCanonical.values());

    const occupied = new Array(tokens.length).fill(false);
    const selectedNonOverlap = [...mappedCandidates]
      .sort((a, b) => {
        const lexicalDiff = b.lexicalCount - a.lexicalCount;
        if (lexicalDiff !== 0) return lexicalDiff;
        return a.start - b.start;
      })
      .filter((candidate) => {
        for (let i = candidate.start; i <= candidate.end; i += 1) {
          if (occupied[i]) return false;
        }
        for (let i = candidate.start; i <= candidate.end; i += 1) {
          occupied[i] = true;
        }
        return true;
      })
      .sort((a, b) => a.start - b.start || a.end - b.end);

    return selectedNonOverlap;
  }

  private extractSpacyPhraseSpans(tokens: SpacyToken[], payload: unknown): PhraseSpanCandidate[] {
    const matcherSpans = this.buildMatcherSpans(tokens);
    const dependencySpans = this.buildDependencySpans(tokens);
    const nounChunkSpans = this.parseNounChunkSpans(payload, tokens.length);
    const constituentSpans = this.parseConstituentSpans(payload, tokens.length);
    const selectedSpans = this.selectCoverageSpans(tokens, [
      ...constituentSpans,
      ...nounChunkSpans,
      ...matcherSpans,
      ...dependencySpans,
    ]);

    const phraseCandidates = selectedSpans
      .flatMap((span) => {
        const text = this.buildSpanText(tokens, span.start, span.end);
        const lexicalCount = tokens
          .slice(span.start, span.end + 1)
          .filter((token) => !token.isPunct).length;
        if (!text || lexicalCount < 2) return [] as PhraseSpanCandidate[];
        return [
          {
            start: span.start,
            end: span.end,
            text,
            lexicalCount,
            role: span.role,
          } satisfies PhraseSpanCandidate,
        ];
      })
      .sort((a, b) => a.start - b.start || a.end - b.end);

    return phraseCandidates;
  }

  private buildCoverageUnitsFromPhraseSpans(
    tokens: SpacyToken[],
    phraseSpans: PhraseSpanCandidate[],
    source: 'ai_phrase' | 'spacy_rule',
  ) {
    const spanByStart = new Map<number, PhraseSpanCandidate>();
    for (const span of [...phraseSpans].sort((a, b) => a.start - b.start || a.end - b.end)) {
      spanByStart.set(span.start, span);
    }

    const rawSegments: Array<{ start: number; end: number; role?: string; stage: 'word' | 'phrase' }> = [];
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

    const mergedSegments = this.mergeTrailingPunctuation(tokens, rawSegments);
    return mergedSegments
      .flatMap((segment, index) => {
        const text = this.buildSpanText(tokens, segment.start, segment.end);
        if (!text) return [] as SentenceLearningUnit[];
        const lexicalCount = tokens
          .slice(segment.start, segment.end + 1)
          .filter((token) => !token.isPunct).length;
        const stage: 'word' | 'phrase' = segment.stage === 'phrase' && lexicalCount > 1 ? 'phrase' : 'word';
        return [
          {
            id: `u${index + 1}`,
            stage,
            text,
            order: index + 1,
            ...(stage === 'phrase' ? { source } : { source: 'spacy_rule' }),
            ...(segment.role ? { role: segment.role } : {}),
          } satisfies SentenceLearningUnit,
        ];
      });
  }

  private buildBaseResultFromTokens(
    englishText: string,
    tokens: SpacyToken[],
    wordMeta: WordMetaItem[],
    phraseSpans: PhraseSpanCandidate[],
    phraseSource: 'ai_phrase' | 'spacy_rule',
  ): SentenceAiResult {
    const sentenceText = englishText.trim();
    const coverageUnits = this.buildCoverageUnitsFromPhraseSpans(tokens, phraseSpans, phraseSource);
    const sentenceUnit: SentenceLearningUnit = {
      id: `u${coverageUnits.length + 1}`,
      stage: 'sentence',
      text: sentenceText,
      order: coverageUnits.length + 1,
      source: 'sentence',
    };

    return {
      chineseText: '',
      analysis: undefined,
      wordMeta,
      learningUnits: this.normalizeLearningUnits(
        [...coverageUnits, sentenceUnit],
        '',
        sentenceText,
      ).filter((unit) => unit.stage === 'word' || unit.stage === 'phrase' || unit.stage === 'sentence'),
      grammarUnits: this.buildSpacyGrammarUnits(tokens),
    };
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
      grammarUnits: this.ensureGrammarUnitsCoverSurfaceSentences(
        this.getSentenceTextFromResult(base),
        enriched.grammarUnits?.length ? enriched.grammarUnits : base.grammarUnits,
        base.grammarUnits,
      ),
    };
  }

  private resolveErrorMessage(error: unknown) {
    if (error instanceof HttpError) return error.message;
    if (error instanceof Error) return error.message;
    return 'unknown error';
  }

  private chunkItems<T>(items: T[], size: number) {
    const chunks: T[][] = [];
    for (let i = 0; i < items.length; i += size) {
      chunks.push(items.slice(i, i + size));
    }
    return chunks;
  }

  private async runWithConcurrency<T>(
    items: T[],
    concurrency: number,
    worker: (item: T, index: number) => Promise<void>,
  ) {
    if (!items.length) return;
    const safeConcurrency = Math.max(1, Math.min(concurrency, items.length));
    let cursor = 0;

    await Promise.all(
      Array.from({ length: safeConcurrency }, async () => {
        while (true) {
          const current = cursor;
          cursor += 1;
          if (current >= items.length) return;
          await worker(items[current], current);
        }
      }),
    );
  }

  private composeBatchData(ctx: PreparedBatchContext, generated: SentenceAiResult): SentenceAiResult {
    const mergedWordMeta = this.mergeWordMetaOnlyEmpty(ctx.existingWordMeta, generated.wordMeta || []);
    const mergedGrammarUnits = ctx.existingGrammarUnits.length
      ? this.mergeGrammarUnitsOnlyEmpty(ctx.existingGrammarUnits, generated.grammarUnits || [])
      : generated.grammarUnits;
    const finalGrammarUnits = this.ensureGrammarUnitsCoverSurfaceSentences(
      ctx.englishText,
      mergedGrammarUnits.length ? mergedGrammarUnits : generated.grammarUnits,
      ctx.skeleton.grammarUnits,
    );
    const finalWordMeta = mergedWordMeta.length ? mergedWordMeta : generated.wordMeta;

    return {
      chineseText: trimString(ctx.item.chineseText) || generated.chineseText || '',
      analysis: trimString(ctx.item.analysis) || generated.analysis,
      wordMeta: finalWordMeta,
      learningUnits: ctx.existingLearningUnits,
      grammarUnits: finalGrammarUnits,
      notice: generated.notice,
      pipeline: generated.pipeline || 'spacy_tokens + ai_phrases + ai_enrich',
    };
  }

  private hydrateLearningUnitsFromWordMeta(units: SentenceLearningUnit[], wordMeta: WordMetaItem[]) {
    if (!units.length || !wordMeta.length) return units;

    const wordMetaByText = new Map<string, WordMetaItem>();
    for (const item of wordMeta) {
      const key = this.normalizeLearningUnitTextKey(item.word);
      if (!key || wordMetaByText.has(key)) continue;
      wordMetaByText.set(key, item);
    }

    return units.map((unit) => {
      if (unit.stage !== 'word') return unit;
      const key = this.normalizeLearningUnitTextKey(unit.text);
      if (!key) return unit;
      const matched = wordMetaByText.get(key);
      if (!matched) return unit;

      return {
        ...unit,
        chineseText: unit.chineseText || matched.meaning || undefined,
        usPhonetic: unit.usPhonetic || matched.usPhonetic || undefined,
        ukPhonetic: unit.ukPhonetic || matched.ukPhonetic || undefined,
      };
    });
  }

  private mergeWordMetaOnlyEmpty(existing: WordMetaItem[], generated: WordMetaItem[]) {
    if (!existing.length) return generated;

    const existingByKey = new Map<string, WordMetaItem>();
    for (const item of existing) {
      const key = normalizeApostropheVariants(item.word).toLowerCase();
      if (!key || existingByKey.has(key)) continue;
      existingByKey.set(key, item);
    }

    const generatedByKey = new Map<string, WordMetaItem>();
    for (const item of generated) {
      const key = normalizeApostropheVariants(item.word).toLowerCase();
      if (!key || generatedByKey.has(key)) continue;
      generatedByKey.set(key, item);
    }

    const merged = existing.map((item) => {
      const key = normalizeApostropheVariants(item.word).toLowerCase();
      const matched = generatedByKey.get(key);
      if (!matched) return item;
      return {
        ...item,
        pos: item.pos || matched.pos,
        tag: item.tag || matched.tag,
        entType: item.entType || matched.entType,
        meaning: item.meaning || matched.meaning,
        usPhonetic: item.usPhonetic || matched.usPhonetic,
        ukPhonetic: item.ukPhonetic || matched.ukPhonetic,
      };
    });

    for (const [key, item] of generatedByKey.entries()) {
      if (existingByKey.has(key)) continue;
      merged.push(item);
    }

    return merged;
  }

  private mergeGrammarUnitsOnlyEmpty(existing: SentenceGrammarUnit[], generated: SentenceGrammarUnit[]) {
    if (!existing.length) return generated;

    const generatedById = new Map(generated.map((item) => [item.id, item]));
    const generatedByKey = new Map(
      generated.map((item) => [
        `${this.normalizeLearningUnitTextKey(item.text)}:${item.order}`,
        item,
      ]),
    );

    return existing.map((item) => {
      const byId = generatedById.get(item.id);
      const byKey = generatedByKey.get(`${this.normalizeLearningUnitTextKey(item.text)}:${item.order}`);
      const matched = byId || byKey;
      if (!matched) return item;

      return {
        ...item,
        role: item.role || matched.role,
        chineseText: item.chineseText || matched.chineseText,
        explanation: item.explanation || matched.explanation,
      };
    });
  }

  private mergeLearningUnitsOnlyEmpty(existing: SentenceLearningUnit[], generated: SentenceLearningUnit[]) {
    if (!existing.length) return generated;

    const generatedById = new Map(generated.map((item) => [item.id, item]));
    const generatedByStageAndText = new Map<string, SentenceLearningUnit[]>();
    const generatedByText = new Map<string, SentenceLearningUnit[]>();
    const generatedIdentity = (item: SentenceLearningUnit) =>
      `${item.id}|${item.order}|${item.stage}|${this.normalizeLearningUnitTextKey(item.text)}`;
    const usedGenerated = new Set<string>();

    for (const item of generated) {
      const normalizedText = this.normalizeLearningUnitTextKey(item.text);
      const stageKey = `${item.stage}:${normalizedText}`;
      if (!generatedByStageAndText.has(stageKey)) {
        generatedByStageAndText.set(stageKey, []);
      }
      generatedByStageAndText.get(stageKey)?.push(item);

      if (!generatedByText.has(normalizedText)) {
        generatedByText.set(normalizedText, []);
      }
      generatedByText.get(normalizedText)?.push(item);
    }

    const pickFirstUnused = (bucket: SentenceLearningUnit[] | undefined) => {
      if (!bucket?.length) return undefined;
      for (const candidate of bucket) {
        const identity = generatedIdentity(candidate);
        if (usedGenerated.has(identity)) continue;
        usedGenerated.add(identity);
        return candidate;
      }
      return undefined;
    };

    return existing.map((item) => {
      const normalizedText = this.normalizeLearningUnitTextKey(item.text);
      const byStageAndText = pickFirstUnused(generatedByStageAndText.get(`${item.stage}:${normalizedText}`));
      const byText = byStageAndText ? undefined : pickFirstUnused(generatedByText.get(normalizedText));
      const byId = generatedById.get(item.id);
      const byIdWithSameText =
        byId && this.normalizeLearningUnitTextKey(byId.text) === normalizedText ? byId : undefined;
      const matched = byStageAndText || byText || byIdWithSameText;
      if (!matched) return item;

      return {
        ...item,
        stage: matched.stage || item.stage,
        chineseText: matched.chineseText || undefined,
        usPhonetic: matched.usPhonetic || undefined,
        ukPhonetic: matched.ukPhonetic || undefined,
        source: matched.source || item.source,
        role: matched.role || item.role,
      };
    });
  }

  private buildSpacyWordMetaSkeletonFromPayload(payload: unknown) {
    const tokens = this.parseSpacyTokens(payload);
    if (!tokens.length) return [];
    return this.buildWordMetaFromSpacy(tokens);
  }

  private buildSpacyBaseResultFromPayload(englishText: string, spacyPayload: unknown): SentenceAiResult {
    const tokens = this.parseSpacyTokens(spacyPayload);
    if (!tokens.length) {
      throw new Error('spaCy返回缺少tokens');
    }

    const wordMeta = this.buildWordMetaFromSpacy(tokens);
    const phraseSpans = this.extractSpacyPhraseSpans(tokens, spacyPayload);
    return this.buildBaseResultFromTokens(englishText, tokens, wordMeta, phraseSpans, 'spacy_rule');
  }

  private async callSpacyAnalyze(englishText: string) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.max(1000, env.spacyTimeoutMs || 360000));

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

  private parseSpacyBatchEnrichResult(
    content: string,
    batch: Array<{
      key: string;
      englishText: string;
      skeleton: SentenceAiResult;
    }>,
  ) {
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
      throw new HttpError(502, 'AI批量补全返回格式错误，无法解析JSON');
    }

    if (!isRecord(parsed) || !Array.isArray(parsed.items)) {
      throw new HttpError(502, 'AI批量补全返回格式错误，items 必须为数组');
    }

    const byKey = new Map(batch.map((item) => [item.key, item]));
    const result = new Map<string, SentenceAiResult>();

    for (const row of parsed.items) {
      if (!isRecord(row)) continue;
      const key = trimString(row.key);
      if (!key) continue;
      const matched = byKey.get(key);
      if (!matched) continue;

      const chineseText = trimString(row.chineseText) || matched.skeleton.chineseText || '';
      const analysis = trimString(row.analysis) || matched.skeleton.analysis;
      const wordMeta = this.normalizeWordMeta(
        Array.isArray(row.wordMeta) ? row.wordMeta : (matched.skeleton.wordMeta as unknown),
      );
      const learningUnits = this.normalizeLearningUnits(
        Array.isArray(row.learningUnits) ? row.learningUnits : (matched.skeleton.learningUnits as unknown),
        chineseText,
        matched.englishText,
      );
      const grammarUnits = this.normalizeGrammarUnits(
        Array.isArray(row.grammarUnits) ? row.grammarUnits : (matched.skeleton.grammarUnits as unknown),
      );

      result.set(key, {
        chineseText,
        analysis,
        wordMeta,
        learningUnits,
        grammarUnits,
      });
    }

    return result;
  }

  private async extractAiPhraseTexts(englishText: string, tokens: SpacyToken[]) {
    const content = await this.requestModelJson(
      this.createSpacyPhraseExtractSystemPrompt(),
      this.createSpacyPhraseExtractUserPrompt(englishText, tokens),
    );
    return this.parsePhraseExtractionResult(content);
  }

  async batchSplitLearningUnits(englishTexts: string[], scheme: BatchSplitScheme = 'meaning-group') {
    try {
      const normalizedTexts = englishTexts.map((text) => text.trim());
      const aiItems = this.parseBatchSplitAiResult(
        await this.requestModelJson(
          this.createBatchSplitSystemPrompt(scheme),
          this.createBatchSplitUserPrompt(normalizedTexts, scheme),
          {
            timeoutMs: Math.max(1000, env.openaiTimeoutMs ?? 360000),
            temperature: 0,
            topP: 0.1,
            maxTokens: 8192,
          },
        ),
        normalizedTexts,
        scheme,
      );

      const items = normalizedTexts.map((englishText, index) => {
        const aiItem = aiItems[index];
        if (aiItem) return aiItem;
        return this.buildBatchSplitItemFromLearningUnits(
          englishText,
          this.buildLearningUnitsFromParts(englishText, [], 'ai_batch_split_unavailable'),
        );
      });

      return { items };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      const items = englishTexts.map((text) =>
        this.buildBatchSplitItemFromLearningUnits(
          text.trim(),
          this.buildLearningUnitsFromParts(text, [], 'ai_batch_split_failed'),
        ),
      );
      return {
        items,
        notice: `AI拆分失败，已仅保留完整句：${message}`,
      };
    }
  }

  async generateWordMetaBatch(items: BatchGenerateWordMetaItem[]) {
    const batchChunkSize = 3;
    const batchChunkConcurrency = 2;
    const batchRequestTimeoutMs = 90_000;
    const singleFallbackConcurrency = 2;
    const singleFallbackTimeoutMs = 120_000;
    const spacySingleConcurrency = 4;

    const spacyPayloads: unknown[] = new Array(items.length);
    await this.runWithConcurrency(
      items.map((item, index) => ({ index, englishText: item.englishText.trim() })),
      spacySingleConcurrency,
      async ({ index, englishText }) => {
        spacyPayloads[index] = await this.callSpacyAnalyze(englishText);
      },
    );

    const prepared: PreparedBatchContext[] = items.map((item, index) => {
      const englishText = item.englishText.trim();
      const existingWordMeta = item.wordMeta?.length ? this.normalizeWordMeta(item.wordMeta as unknown) : [];
      const existingLearningUnits = item.learningUnits?.length
        ? this.normalizeLearningUnits(item.learningUnits, item.chineseText || '', englishText)
        : [];
      const existingGrammarUnits = item.grammarUnits?.length ? this.normalizeGrammarUnits(item.grammarUnits) : [];
      const hasLockedLearningUnits = existingLearningUnits.length > 0;
      const spacyWordMeta = this.buildSpacyWordMetaSkeletonFromPayload(spacyPayloads[index]);

      let skeleton: SentenceAiResult;
      if (hasLockedLearningUnits) {
        skeleton = {
          chineseText: trimString(item.chineseText),
          analysis: trimString(item.analysis) || undefined,
          wordMeta: existingWordMeta.length
            ? this.mergeWordMetaOnlyEmpty(existingWordMeta, spacyWordMeta)
            : spacyWordMeta,
          learningUnits: existingLearningUnits,
          grammarUnits: existingGrammarUnits,
        };
      } else {
        skeleton = this.buildSpacyBaseResultFromPayload(englishText, spacyPayloads[index]);
        skeleton.grammarUnits = existingGrammarUnits;
      }

      return {
        index,
        item,
        englishText,
        existingWordMeta,
        existingLearningUnits,
        existingGrammarUnits,
        hasLockedLearningUnits,
        skeleton,
      };
    });

    const results: Array<{
      key: string;
      success: boolean;
      data?: SentenceAiResult;
      error?: string;
      notice?: string;
      pipeline?: string;
    }> = new Array(items.length);

    const fillWithSingleFallback = async (ctx: PreparedBatchContext, fallbackReason: string) => {
      try {
        const enrichedContent = await this.requestModelJson(
          this.createSpacyEnrichSystemPrompt(),
          this.createSpacyEnrichUserPrompt(ctx.englishText, ctx.skeleton),
          {
            timeoutMs: singleFallbackTimeoutMs,
            temperature: 0.6,
            maxTokens: 4096,
          },
        );
        const enrichedResult = this.parseAiResult(enrichedContent, ctx.englishText);
        const generated = this.mergeEnrichment(ctx.skeleton, enrichedResult);
        const data = this.composeBatchData(ctx, generated);
        const normalizedReason = fallbackReason.trim();
        const fallbackNotice = normalizedReason
          ? `批量补全降级单条处理：${normalizedReason}`
          : '批量补全降级单条处理';
        data.notice = data.notice ? `${data.notice}；${fallbackNotice}` : fallbackNotice;

        results[ctx.index] = {
          key: ctx.item.key,
          success: true,
          data,
          notice: data.notice,
          pipeline: data.pipeline,
        };
      } catch (error) {
        results[ctx.index] = {
          key: ctx.item.key,
          success: false,
          error: this.resolveErrorMessage(error),
        };
      }
    };

    const chunks = this.chunkItems(prepared, batchChunkSize);
    await this.runWithConcurrency(chunks, batchChunkConcurrency, async (chunk) => {
      const chunkBatch = chunk.map((ctx) => ({
        key: ctx.item.key,
        englishText: ctx.englishText,
        skeleton: ctx.skeleton,
      }));
      const fallbackQueue: PreparedBatchContext[] = [];
      let batchFailureReason = '';
      try {
        const content = await this.requestModelJson(
          this.createSpacyBatchEnrichSystemPrompt(),
          this.createSpacyBatchEnrichUserPrompt(chunkBatch),
          {
            timeoutMs: batchRequestTimeoutMs,
            temperature: 0.5,
            maxTokens: 6144,
          },
        );

        const enrichedMap = this.parseSpacyBatchEnrichResult(content, chunkBatch);
        for (const ctx of chunk) {
          const enriched = enrichedMap.get(ctx.item.key);
          if (!enriched) {
            fallbackQueue.push(ctx);
            continue;
          }

          const generated = this.mergeEnrichment(ctx.skeleton, enriched);
          const data = this.composeBatchData(ctx, generated);
          results[ctx.index] = {
            key: ctx.item.key,
            success: true,
            data,
            notice: data.notice,
            pipeline: data.pipeline,
          };
        }

        if (fallbackQueue.length) {
          batchFailureReason = '批量返回存在缺失项';
        }
      } catch (error) {
        batchFailureReason = this.resolveErrorMessage(error);
        fallbackQueue.push(...chunk);
      }

      if (!fallbackQueue.length) return;
      await this.runWithConcurrency(fallbackQueue, singleFallbackConcurrency, async (ctx) => {
        await fillWithSingleFallback(ctx, batchFailureReason);
      });
    });

    for (let index = 0; index < results.length; index += 1) {
      if (results[index]) continue;
      results[index] = {
        key: items[index].key,
        success: false,
        error: '批量补全未返回结果',
      };
    }

    const success = results.filter((item) => item.success).length;
    const failed = results.length - success;

    return {
      items: results,
      summary: {
        total: results.length,
        success,
        failed,
      },
    };
  }

  private async generateWordMetaWithSpacyPayload(englishText: string, spacyPayload: unknown) {
    const tokens = this.parseSpacyTokens(spacyPayload);
    if (!tokens.length) {
      throw new Error('spaCy返回缺少tokens');
    }
    const wordMeta = this.buildWordMetaFromSpacy(tokens);

    let phraseSpans: PhraseSpanCandidate[] = [];
    let phraseSource: 'ai_phrase' | 'spacy_rule' = 'ai_phrase';
    let phraseSourcePipeline: SentenceAiResult['pipeline'] = 'spacy_tokens + ai_phrases + ai_enrich';
    try {
      const aiPhrases = await this.extractAiPhraseTexts(englishText, tokens);
      phraseSpans = this.resolveAiPhraseSpans(tokens, aiPhrases);
      if (!phraseSpans.length) {
        phraseSpans = this.extractSpacyPhraseSpans(tokens, spacyPayload);
        phraseSource = 'spacy_rule';
        phraseSourcePipeline = 'spacy_tokens + fallback_spacy_phrases + ai_enrich';
      }
    } catch {
      phraseSpans = this.extractSpacyPhraseSpans(tokens, spacyPayload);
      phraseSource = 'spacy_rule';
      phraseSourcePipeline = 'spacy_tokens + fallback_spacy_phrases + ai_enrich';
    }

    const baseResult = this.buildBaseResultFromTokens(englishText, tokens, wordMeta, phraseSpans, phraseSource);
    const enrichedContent = await this.requestModelJson(
      this.createSpacyEnrichSystemPrompt(),
      this.createSpacyEnrichUserPrompt(englishText, baseResult),
    );
    const enrichedResult = this.parseAiResult(enrichedContent, englishText);
    const merged = this.mergeEnrichment(baseResult, enrichedResult);

    return {
      ...merged,
      pipeline: phraseSourcePipeline,
    };
  }

  async generateWordMeta(englishText: string) {
    try {
      const spacyPayload = await this.callSpacyAnalyze(englishText);
      return await this.generateWordMetaWithSpacyPayload(englishText, spacyPayload);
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

  async regenerateWordMetaByWord(word: string) {
    const input = word.trim();
    if (!input) {
      throw new HttpError(400, '单词不能为空');
    }

    const content = await this.requestModelJson(
      this.createWordMetaByWordSystemPrompt(),
      this.createWordMetaByWordUserPrompt(input),
      {
        timeoutMs: Math.max(1000, env.openaiTimeoutMs ?? 360000),
        temperature: 0.3,
        maxTokens: 1024,
      },
    );
    const matched = this.parseWordMetaByWordResult(content, input);
    let meaning = matched.meaning || '';
    if (!this.hasChineseText(meaning)) {
      const regeneratedMeaning = await this.regenerateChineseMeaning(input, meaning);
      if (this.hasChineseText(regeneratedMeaning)) {
        meaning = regeneratedMeaning;
      }
    }

    return {
      word: input,
      meaning,
      usPhonetic: matched.usPhonetic || '',
      ukPhonetic: matched.ukPhonetic || '',
      pos: matched.pos || null,
      tag: matched.tag || null,
      entType: matched.entType || null,
      pipeline: 'ai_word_only',
    };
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
          grammarUnits: aiResult.grammarUnits as unknown as Prisma.InputJsonValue,
          teachingNotes: {
            aiProvider: env.openaiModel,
            generatedAt: new Date().toISOString(),
            pipeline: aiResult.pipeline || 'spacy_tokens + ai_phrases + ai_enrich',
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
      grammarUnits: aiResult.grammarUnits,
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
      const stored = await this.persistGeneratedCoverToCos(imageUrl, input.coursePublicId);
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

  async prewarmChapterTts(input: z.infer<typeof prewarmChapterTtsBodySchema>) {
    if (!isPublicId('chapter', input.chapterPublicId)) {
      throw new HttpError(404, '章节不存在');
    }
    if (!this.storageService.isConfigured()) {
      throw new HttpError(400, 'COS 未配置，无法执行TTS预热');
    }

    const includeLearningUnits = input.includeLearningUnits ?? true;
    const chapter = await prisma.chapter.findFirst({
      where: {
        publicId: input.chapterPublicId,
        deletedAt: null,
        course: { deletedAt: null },
      },
      select: {
        id: true,
        publicId: true,
        title: true,
        sentences: {
          where: { deletedAt: null },
          select: {
            id: true,
            publicId: true,
            order: true,
            englishText: true,
            learningUnits: true,
          },
          orderBy: { order: 'asc' },
        },
      },
    });

    if (!chapter) {
      throw new HttpError(404, '章节不存在');
    }

    const textItems: Array<{ key: string; text: string }> = [];
    for (const sentence of chapter.sentences) {
      const sentenceText = trimString(sentence.englishText);
      if (sentenceText) {
        textItems.push({ key: `s:${sentence.publicId}`, text: sentenceText });
      }
      if (!includeLearningUnits) continue;

      const units = Array.isArray(sentence.learningUnits) ? sentence.learningUnits : [];
      for (const unit of units) {
        if (!isRecord(unit)) continue;
        const stage = trimString(unit.stage).toLowerCase();
        if (stage === 'sentence') continue;
        const text = trimString(unit.text);
        if (text) {
          const unitId = trimString(unit.id) || `idx-${sentence.order}`;
          textItems.push({ key: `u:${sentence.publicId}:${unitId}`, text });
        }
      }
    }

    const dedupedMap = new Map<string, { key: string; text: string }>();
    for (const item of textItems) {
      const normalized = this.normalizeLearningUnitTextKey(item.text);
      if (!normalized || dedupedMap.has(normalized)) continue;
      dedupedMap.set(normalized, item);
    }
    const allItems = Array.from(dedupedMap.values());

    const selectedKeySet = new Set((input.selectedItems || []).map((item) => trimString(item.key)).filter(Boolean));
    const selectedTextMap = new Map(
      (input.selectedItems || [])
        .map((item) => ({ key: trimString(item.key), text: trimString(item.text) }))
        .filter((item) => item.key && item.text)
        .map((item) => [item.key, item.text] as const),
    );
    const selectedTextKeySet = new Set(
      (input.selectedItems || [])
        .map((item) => this.normalizeLearningUnitTextKey(trimString(item.text)))
        .filter(Boolean),
    );

    const targetItems = selectedKeySet.size || selectedTextKeySet.size
      ? allItems.filter((item) => {
        if (selectedKeySet.has(item.key)) return true;
        const normalized = this.normalizeLearningUnitTextKey(item.text);
        return !!normalized && selectedTextKeySet.has(normalized);
      })
      : allItems;

    if (selectedKeySet.size && !targetItems.length) {
      throw new HttpError(400, '未匹配到可预热的文本，请刷新后重试');
    }

    const startedAt = Date.now();
    const provider = input.provider || 'edge';
    const providerEndpoints = this.parseTtsProviderEndpoints();
    const resolvedEndpoint = providerEndpoints.find((item) => {
      if (item.provider !== provider) return false;
      if (provider === 'edge') return true;
      if (provider === 'tencent') return true;
      return item.baseUrl === trimString(input.serviceBaseUrl);
    });
    if (provider === 'kokoro' && !resolvedEndpoint) {
      throw new HttpError(400, 'TTS服务地址不在允许列表中');
    }
    const serviceBaseUrl = provider === 'kokoro' ? trimString(resolvedEndpoint?.baseUrl || input.serviceBaseUrl) : undefined;
    const voice = trimString(input.voice)
      || trimString(resolvedEndpoint?.defaultVoice)
      || (provider === 'edge'
        ? this.getDefaultTtsVoiceCode()
        : provider === 'tencent'
          ? this.tencentTtsService.listVoices()[0]?.value || ''
          : 'af_heart');
    const itemResults: Array<{ key: string; text: string; success: boolean; error?: string }> = [];
    const requestIntervalMs = provider === 'kokoro' ? 0 : 120;
    const retryDelayMs = provider === 'kokoro' ? 900 : 500;

    const wait = async (ms: number) => {
      await new Promise<void>((resolve) => setTimeout(resolve, ms));
    };

    const shouldRetry = (error: unknown) => {
      const message = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
      return (
        message.includes('429')
        || message.includes('too many')
        || message.includes('频繁')
        || message.includes('rate limit')
        || message.includes('timeout')
        || message.includes('504')
        || message.includes('limitexceeded')
        || message.includes('noresource')
      );
    };

    const prewarmOne = async (text: string) => {
      if (provider === 'tencent') {
        await this.tencentTtsService.fetchAudioUrl({
          text,
          voice,
        });
        return;
      }
      if (provider === 'kokoro') {
        await this.kokoroTtsService.fetchAudioUrl({
          baseUrl: serviceBaseUrl || '',
          text,
          voice,
          langCode: trimString(resolvedEndpoint?.langCode) || KOKORO_DEFAULT_LANG_CODE,
          format: KOKORO_DEFAULT_FORMAT,
        });
        return;
      }
      await this.ttsService.fetchAudioUrl({
        text,
        voice,
        accent: 'us',
      });
    };

    for (const item of targetItems) {
      try {
        await prewarmOne(item.text);
        itemResults.push({
          key: item.key,
          text: selectedTextMap.get(item.key) || item.text,
          success: true,
        });
      } catch (error) {
        if (shouldRetry(error)) {
          try {
            await wait(retryDelayMs);
            await prewarmOne(item.text);
            itemResults.push({
              key: item.key,
              text: selectedTextMap.get(item.key) || item.text,
              success: true,
            });
            if (requestIntervalMs > 0) await wait(requestIntervalMs);
            continue;
          } catch (retryError) {
            itemResults.push({
              key: item.key,
              text: selectedTextMap.get(item.key) || item.text,
              success: false,
              error: retryError instanceof Error ? retryError.message : 'unknown error',
            });
          }
        } else {
          itemResults.push({
            key: item.key,
            text: selectedTextMap.get(item.key) || item.text,
            success: false,
            error: error instanceof Error ? error.message : 'unknown error',
          });
        }
      }
      if (requestIntervalMs > 0) await wait(requestIntervalMs);
    }

    const successCount = itemResults.filter((item) => item.success).length;
    const failedDetails = itemResults
      .filter((item) => !item.success)
      .map((item) => ({
        key: item.key,
        text: item.text.length > 120 ? `${item.text.slice(0, 117)}...` : item.text,
        error: item.error || 'unknown error',
      }));

    return {
      chapterPublicId: chapter.publicId,
      chapterTitle: chapter.title,
      includeLearningUnits,
      provider,
      serviceBaseUrl,
      voice,
      items: itemResults,
      summary: {
        total: targetItems.length,
        success: successCount,
        failed: failedDetails.length,
        durationMs: Date.now() - startedAt,
      },
      failedDetails,
    };
  }
}
