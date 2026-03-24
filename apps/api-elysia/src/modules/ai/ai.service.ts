import { learningUnitSchema, z } from "@english/schemas";
import type { Prisma } from "@prisma/client";
import OpenAI from "openai";
import { env } from "../../lib/env";
import { HttpError } from "../../lib/http";
import { prisma } from "../../lib/prisma";

export interface WordMetaItem {
  word: string;
  usPhonetic?: string;
  ukPhonetic?: string;
  pos?: string;
  posTag?:
    | "noun"
    | "verb"
    | "adjective"
    | "adverb"
    | "pronoun"
    | "preposition"
    | "article"
    | "modal"
    | "conjunction"
    | "interjection"
    | "phrase"
    | "person_name";
  meaning?: string;
}

export interface SentenceAiResult {
  chineseText: string;
  analysis?: string;
  wordMeta: WordMetaItem[];
  learningUnits: SentenceLearningUnit[];
}

interface SentenceLearningUnit {
  id: string;
  stage: "word" | "phrase" | "sentence";
  text: string;
  chineseText?: string;
  usPhonetic?: string;
  ukPhonetic?: string;
  order: number;
  source?: string;
  role?: string;
}

export const generateWordMetaBodySchema = z.object({
  englishText: z
    .string()
    .trim()
    .min(1, { message: "英文句子不能为空" })
    .max(500),
});

export const generateBySentenceBodySchema = z.object({
  save: z.boolean().optional(),
});

let client: OpenAI | null = null;

function getClient() {
  if (!env.openaiApiKey) {
    throw new HttpError(400, "OPENAI_API_KEY未配置");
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
  private normalizeLearningUnitTextKey(value: string) {
    return value
      .toLowerCase()
      .trim()
      .replace(/[\p{P}\p{S}]/gu, "")
      .replace(/\s+/g, " ");
  }

  private normalizePosTag(value: unknown): WordMetaItem["posTag"] {
    const raw = String(value || "").trim();
    if (
      raw === "noun" ||
      raw === "verb" ||
      raw === "adjective" ||
      raw === "adverb" ||
      raw === "pronoun" ||
      raw === "preposition" ||
      raw === "article" ||
      raw === "modal" ||
      raw === "conjunction" ||
      raw === "interjection" ||
      raw === "phrase" ||
      raw === "person_name"
    ) {
      return raw;
    }
    return undefined;
  }

  private normalizeWordMeta(parsed: unknown): WordMetaItem[] {
    if (!Array.isArray(parsed)) {
      throw new HttpError(502, "AI返回格式错误，wordMeta必须为数组");
    }

    const deduped = new Map<string, WordMetaItem>();

    for (const [index, item] of parsed.entries()) {
      if (!item || typeof item !== "object") {
        throw new HttpError(502, `AI返回第${index + 1}项格式错误`);
      }

      const row = item as Record<string, unknown>;
      const word = String(row.word || "").trim();
      if (!word) {
        continue;
      }

      const normalizedKey = word.toLowerCase();
      if (deduped.has(normalizedKey)) {
        continue;
      }

      const posTag = this.normalizePosTag(row.posTag);
      deduped.set(normalizedKey, {
        word,
        usPhonetic: String(row.usPhonetic || "").trim() || undefined,
        ukPhonetic: String(row.ukPhonetic || "").trim() || undefined,
        pos:
          String(row.pos || "").trim() ||
          (posTag === "person_name" ? "人名" : undefined),
        posTag,
        meaning: String(row.meaning || "").trim() || undefined,
      } satisfies WordMetaItem);
    }

    return Array.from(deduped.values());
  }

  private parseAiResult(
    content: string,
    sourceEnglishText: string,
  ): SentenceAiResult {
    const cleaned = content.trim();
    const unwrapped = cleaned
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(unwrapped);
    } catch {
      throw new HttpError(502, "AI返回格式错误，无法解析JSON");
    }

    if (Array.isArray(parsed)) {
      return {
        chineseText: "",
        analysis: undefined,
        wordMeta: this.normalizeWordMeta(parsed),
        learningUnits: [],
      };
    }

    if (!parsed || typeof parsed !== "object") {
      throw new HttpError(502, "AI返回格式错误，预期为对象");
    }

    const row = parsed as Record<string, unknown>;
    const learningUnits = this.normalizeLearningUnits(
      row.learningUnits,
      String(row.chineseText || "").trim(),
      row.wordMeta,
      sourceEnglishText,
    );
    return {
      chineseText: String(row.chineseText || "").trim(),
      analysis: String(row.analysis || "").trim() || undefined,
      wordMeta: this.normalizeWordMeta(row.wordMeta),
      learningUnits,
    };
  }

  private normalizeLearningUnits(
    parsed: unknown,
    fallbackChineseText: string,
    wordMeta: unknown,
    fallbackSentenceText: string,
  ): SentenceLearningUnit[] {
    const normalizedWordMeta = Array.isArray(wordMeta)
      ? this.normalizeWordMeta(wordMeta)
      : [];
    const sentenceFallback: SentenceLearningUnit = {
      id: "sentence-0",
      stage: "sentence",
      text: fallbackSentenceText.trim(),
      chineseText: fallbackChineseText || undefined,
      order: 0,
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
      .map((result) => {
        const value = result.data;
        if (value.stage !== "word") return value;
        const match = normalizedWordMeta.find(
          (meta) =>
            meta.word.trim().toLowerCase() === value.text.trim().toLowerCase(),
        );
        return {
          ...value,
          usPhonetic: value.usPhonetic || match?.usPhonetic,
          ukPhonetic: value.ukPhonetic || match?.ukPhonetic,
        } satisfies SentenceLearningUnit;
      });

    const deduped = new Map<string, SentenceLearningUnit>();
    const sentenceUnits = normalizedUnits.filter((item) => item.stage === "sentence");

    for (const item of normalizedUnits) {
      const key = this.normalizeLearningUnitTextKey(item.text);
      if (!key) continue;

      const existing = deduped.get(key);
      if (!existing) {
        deduped.set(key, item);
        continue;
      }

      const shouldReplace =
        existing.stage !== "sentence" && item.stage === "sentence";

      if (shouldReplace) {
        deduped.set(key, item);
      }
    }

    const units = Array.from(deduped.values()).sort(
      (a, b) =>
        a.order - b.order ||
        a.stage.localeCompare(b.stage) ||
        a.id.localeCompare(b.id),
    );

    const hasSentence = units.some((item) => item.stage === "sentence");
    const withSentence = hasSentence
      ? units
      : sentenceFallback.text
        ? [...units, sentenceFallback]
        : units;

    const nonSentenceUnits = withSentence
      .filter((item) => item.stage !== "sentence")
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const finalSentenceUnit =
      withSentence
        .filter((item) => item.stage === "sentence")
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
        .at(-1) || sentenceFallback;

    return [...nonSentenceUnits, finalSentenceUnit].map((item, index) => ({
      ...item,
      order: index + 1,
      id: `u${index + 1}`,
    }));
  }

  private createSystemPrompt() {
    return [
      "你是英语教学内容结构化助手。",
      "任务：根据输入的英文句子，生成适合英语学习系统使用的精简 JSON 数据。",
      "目标：生成整句中文释义 chineseText、简短易懂的整句解析 analysis、逐词信息 wordMeta、以及适合学习者练习的 learningUnits。",
      "输出要求：",
      "1) 只能返回严格 JSON 对象。",
      "2) 不要返回任何解释文字。",
      "3) 不要使用 markdown，不要使用代码块。",
      '4) JSON 结构固定为：{"chineseText":"","analysis":"","wordMeta":[{"word":"","usPhonetic":"","ukPhonetic":"","pos":"","posTag":"","meaning":""}],"learningUnits":[{"id":"","stage":"word|phrase|sentence","text":"","chineseText":"","usPhonetic":"","ukPhonetic":"","order":0}]}。',
      "字段规则：",
      "1) chineseText 必须是整句自然中文，简洁、准确、符合中文表达习惯。",
      "2) analysis 用学习者容易理解的话，简短解释整句核心意思和结构，不要堆砌过重语法术语，长度控制在 1 到 2 句。",
      "3) wordMeta 只保留句子中的真实单词，不包含标点。",
      "4) wordMeta.word 必须和原句分词一致。",
      "5) usPhonetic / ukPhonetic 尽量提供，不确定可以留空字符串。",
      "6) pos 用中文简短词性。",
      "7) posTag 只能是：noun, verb, adjective, adverb, pronoun, preposition, article, modal, conjunction, interjection, phrase, person_name。",
      "8) meaning 用简短中文词义。",
      "9) learningUnits.stage 只能是 word、phrase、sentence。",
      "10) learningUnits 必须包含一个 sentence 单元，且必须是最后一个单元；sentence.text 必须等于原句并保留原句大小写和标点。",
      "11) word 单元只输出真正值得单独练习的单词，不要为了凑数量把所有词都拆出来。",
      "12) phrase 单元只能输出自然、完整、可迁移的短语，不要输出不完整支架，例如不要输出 Nice to。",
      "13) 去重规则：对 learningUnits.text 做规范化（转小写、去掉前后空格、去掉所有中英文标点）后，不能重复。",
      "14) 如果 phrase 和 sentence 规范化后相同，优先保留 sentence。",
      "15) 顺序必须是：先 word，再 phrase，最后 sentence。",
      "16) 短语和整句如能判断读音，需单独给 usPhonetic / ukPhonetic；不要依赖前端拼接音标。",
      "17) id 使用 u1, u2, u3... 这种顺序编号；order 从 1 开始递增，并与最终输出顺序一致。",
      "18) 宁可少拆，也不要乱拆；不要输出重复、别扭、不完整的练习项。",
    ].join("\n");
  }

  private createUserPrompt(text: string) {
    return `请根据下面这句英文生成完整 JSON：\n\n英文句子：${text}`;
  }

  async generateWordMeta(englishText: string) {
    let content = "";

    try {
      const completion = await getClient().chat.completions.create({
        model: env.openaiModel,
        messages: [
          { role: "system", content: this.createSystemPrompt() },
          { role: "user", content: this.createUserPrompt(englishText) },
        ],
        thinking: {
          type: "disabled",
        },
        frequency_penalty: 0,
        max_tokens: 4096,
        presence_penalty: 0,
        response_format: { type: "json_object" },
        temperature: 1.3,
        top_p: 1,
        stream: false,
      } as any);

      content = completion.choices?.[0]?.message?.content?.trim() || "";
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      throw new HttpError(502, `OpenAI SDK请求失败: ${message}`);
    }

    if (!content) {
      throw new HttpError(502, "模型未返回内容");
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
      throw new HttpError(404, "句子不存在");
    }

    const aiResult = await this.generateWordMeta(sentence.englishText);

    if (save) {
      await prisma.sentence.update({
        where: { id: sentenceId },
        data: {
          chineseText: aiResult.chineseText || sentence.chineseText,
          analysis: aiResult.analysis,
          wordMeta: aiResult.wordMeta as unknown as Prisma.InputJsonValue,
          learningUnits:
            aiResult.learningUnits as unknown as Prisma.InputJsonValue,
          teachingNotes: {
            aiProvider: env.openaiModel,
            generatedAt: new Date().toISOString(),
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
    };
  }
}
