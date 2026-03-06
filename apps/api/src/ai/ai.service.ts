import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import OpenAI from "openai";
import { PrismaService } from "../prisma/prisma.service";

export interface WordMetaItem {
  word: string;
  usPhonetic?: string;
  ukPhonetic?: string;
  pos?: string;
  meaning?: string;
}

export interface SentenceAiResult {
  chineseText: string;
  wordMeta: WordMetaItem[];
}

@Injectable()
export class AiService {
  constructor(private readonly prisma: PrismaService) {}
  private client: OpenAI | null = null;

  private get apiKey() {
    return (
      process.env.OPENAI_API_KEY?.trim() ||
      process.env.DEEPSEEK_API_KEY?.trim() ||
      ""
    );
  }

  private get baseUrl() {
    return (
      process.env.OPENAI_BASE_URL?.trim() ||
      process.env.DEEPSEEK_BASE_URL?.trim() ||
      "https://api.deepseek.com"
    ).replace(/\/$/, "");
  }

  private get model() {
    return (
      process.env.OPENAI_MODEL?.trim() ||
      process.env.DEEPSEEK_MODEL?.trim() ||
      "deepseek-v3.2"
    );
  }

  private getClient() {
    if (!this.apiKey) {
      throw new BadRequestException("OPENAI_API_KEY未配置");
    }

    if (!this.client) {
      this.client = new OpenAI({
        apiKey: this.apiKey,
        baseURL: this.baseUrl,
      });
    }
    return this.client;
  }

  private normalizeWordMeta(parsed: unknown): WordMetaItem[] {
    if (!Array.isArray(parsed)) {
      throw new BadGatewayException("AI返回格式错误，wordMeta必须为数组");
    }

    return parsed.map((item, index) => {
      if (!item || typeof item !== "object") {
        throw new BadGatewayException(`AI返回第${index + 1}项格式错误`);
      }
      const row = item as Record<string, unknown>;
      const word = String(row.word || "").trim();
      if (!word) {
        throw new BadGatewayException(`AI返回第${index + 1}项缺少word`);
      }
      return {
        word,
        usPhonetic: String(row.usPhonetic || "").trim() || undefined,
        ukPhonetic: String(row.ukPhonetic || "").trim() || undefined,
        pos: String(row.pos || "").trim() || undefined,
        meaning: String(row.meaning || "").trim() || undefined,
      } satisfies WordMetaItem;
    });
  }

  private parseAiResult(content: string): SentenceAiResult {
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
      throw new BadGatewayException("AI返回格式错误，无法解析JSON");
    }

    if (Array.isArray(parsed)) {
      return {
        chineseText: "",
        wordMeta: this.normalizeWordMeta(parsed),
      };
    }

    if (!parsed || typeof parsed !== "object") {
      throw new BadGatewayException("AI返回格式错误，预期为对象");
    }

    const row = parsed as Record<string, unknown>;
    return {
      chineseText: String(row.chineseText || "").trim(),
      wordMeta: this.normalizeWordMeta(row.wordMeta),
    };
  }

  private getData(text: string) {
    const prompt = [
      "你是英语教学数据标注助手。",
      "请对输入英文句子生成中文释义与逐词标注，返回严格JSON对象，不要返回任何解释文本。",
      'JSON结构为: {"chineseText":"","wordMeta":[{"word":"","usPhonetic":"","ukPhonetic":"","pos":"","meaning":""}]}',
      "要求:",
      "0) 必须返回合法JSON对象，且包含chineseText和wordMeta字段。",
      "1) word必须与句子分词一致，不包含标点。",
      "2) usPhonetic和ukPhonetic要根据当前单词在句子中的读法给出，比如功能性，词性变化，语流音变等，不确定可留空字符串。",
      "3) pos用中文简短词性，如 名词/动词/形容词/副词/代词/介词/冠词/情态动词。",
      "4) meaning给中文词义，简短准确。",
      "5) chineseText必须是整句中文释义。",
      "6) 输出必须是JSON对象，不要markdown代码块。",
      `英文句子: ${text}`,
    ].join("\n");
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: "你是严格输出JSON的NLP助手。" },
      { role: "user", content: prompt },
    ];
    const data = {
      model: this.model,
      messages,
      thinking: {
        type: "disabled",
      },
      frequency_penalty: 0,
      max_tokens: 4096,
      presence_penalty: 0,
      response_format: {
        type: "json_object" as const,
      },
      stop: null,
      stream: false as const,
      stream_options: null,
      temperature: 1.3,
      top_p: 1,
      tools: [],
      tool_choice: "none" as const,
      logprobs: false,
      top_logprobs: null,
    };
    return data;
  }

  async generateWordMeta(englishText: string) {
    let content = "";

    try {
      const completion = await this.getClient().chat.completions.create(
        this.getData(englishText),
      );
      content = completion.choices?.[0]?.message?.content?.trim() || "";
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      throw new BadGatewayException(`OpenAI SDK请求失败: ${message}`);
    }

    if (!content) {
      throw new BadGatewayException("模型未返回内容");
    }

    return this.parseAiResult(content);
  }

  async generateWordMetaForSentence(sentenceId: number, save = true) {
    const sentence = await this.prisma.sentence.findUnique({
      where: { id: sentenceId },
    });
    if (!sentence) {
      throw new NotFoundException("句子不存在");
    }

    const aiResult = await this.generateWordMeta(sentence.englishText);

    if (save) {
      await this.prisma.sentence.update({
        where: { id: sentenceId },
        data: {
          chineseText: aiResult.chineseText || sentence.chineseText,
          wordMeta: aiResult.wordMeta as unknown as Prisma.InputJsonValue,
        },
      });
    }

    return {
      sentenceId,
      saved: save,
      chineseText: aiResult.chineseText,
      wordMeta: aiResult.wordMeta,
    };
  }
}
