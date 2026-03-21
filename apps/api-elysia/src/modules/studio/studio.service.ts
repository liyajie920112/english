import type { Prisma } from '@prisma/client';
import OpenAI from 'openai';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { StorageService } from '../storage/storage.service';
import type {
  CreateStudioChapterDraftInput,
  CreateStudioCourseDraftInput,
  CreateStudioSentenceDraftInput,
  CreateStudioStoryDraftInput,
  StudioImportFormatBody,
  StudioKnowledgePointsBody,
  StudioLanguageInfoBody,
  StudioSentenceChunksBody,
  StudioStoryBody,
  UpdateStudioChapterDraftInput,
  UpdateStudioCourseDraftInput,
  UpdateStudioSentenceDraftInput,
  UpdateStudioStoryDraftInput,
} from './studio.schemas';

let client: OpenAI | null = null;

function getClient() {
  if (!env.openaiApiKey) {
    throw new HttpError(400, 'OPENAI_API_KEY未配置');
  }
  if (!client) {
    client = new OpenAI({ apiKey: env.openaiApiKey, baseURL: env.openaiBaseUrl });
  }
  return client;
}

const draftInclude = {
  category: true,
  chapters: {
    where: { deletedAt: null },
    orderBy: [{ order: 'asc' }, { id: 'asc' }],
    include: {
      sentences: {
        where: { deletedAt: null },
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
        include: {
          chunks: { orderBy: [{ order: 'asc' }, { id: 'asc' }] },
          knowledgePoints: { orderBy: [{ order: 'asc' }, { id: 'asc' }] },
        },
      },
      stories: {
        where: { deletedAt: null },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      },
    },
  },
} satisfies Prisma.StudioCourseDraftInclude;

type DraftTree = Prisma.StudioCourseDraftGetPayload<{ include: typeof draftInclude }>;

export class StudioService {
  private readonly storageService = new StorageService();

  async listCourseDrafts() {
    const drafts = await prisma.studioCourseDraft.findMany({
      where: { deletedAt: null },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      include: {
        category: true,
        chapters: {
          where: { deletedAt: null },
          select: {
            id: true,
            sentences: { where: { deletedAt: null }, select: { id: true } },
            stories: { where: { deletedAt: null }, select: { id: true } },
          },
        },
      },
    });
    return Promise.all(
      drafts.map(async (draft) => ({
        ...(await this.attachCoverUrl(draft)),
        chapterCount: draft.chapters.length,
        sentenceCount: draft.chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0),
        storyCount: draft.chapters.reduce((sum, chapter) => sum + chapter.stories.length, 0),
        stats: {
          chapterCount: draft.chapters.length,
          sentenceCount: draft.chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0),
          storyCount: draft.chapters.reduce((sum, chapter) => sum + chapter.stories.length, 0),
        },
      })),
    );
  }

  async createCourseDraft(input: CreateStudioCourseDraftInput) {
    await this.assertCategoryExists(input.categoryId);
    await this.assertCourseExists(input.publishedCourseId);
    const created = await prisma.studioCourseDraft.create({
      data: {
        title: input.title,
        description: input.description,
        coverKey: input.coverKey,
        categoryId: input.categoryId ?? undefined,
        publishedCourseId: input.publishedCourseId ?? undefined,
      },
      include: draftInclude,
    });
    return this.decorateDraft(created);
  }

  async cloneCourseToDraft(courseId: number) {
    const course = await prisma.course.findFirst({
      where: { id: courseId, deletedAt: null },
      include: {
        chapters: {
          where: { deletedAt: null },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            sentences: {
              where: { deletedAt: null },
              orderBy: [{ order: 'asc' }, { id: 'asc' }],
            },
          },
        },
      },
    });
    if (!course) throw new HttpError(404, '正式课程不存在');

    const created = await prisma.studioCourseDraft.create({
      data: {
        title: course.title,
        description: course.description,
        coverKey: course.coverKey,
        categoryId: course.categoryId,
        publishedCourseId: course.id,
        chapters: {
          create: course.chapters.map((chapter) => ({
            title: chapter.title,
            description: chapter.description,
            order: chapter.order,
            sentences: {
              create: chapter.sentences.map((sentence) => {
                const wordMeta = this.extractWordMeta(sentence.wordMeta);
                const practiceUnits = this.extractPracticeUnits(sentence.practiceUnits);
                return {
                  englishText: sentence.englishText,
                  chineseText: sentence.chineseText,
                  audioUrl: sentence.audioUrl,
                  order: sentence.order,
                  phonetics: { wordMeta },
                  keyPhrases: this.extractKeyPhrases(practiceUnits),
                  chunks: {
                    create: this.extractChunks(practiceUnits).map((chunk, index) => ({
                      text: chunk.text,
                      meaning: chunk.meaning,
                      order: index,
                    })),
                  },
                };
              }),
            },
          })),
        },
      },
      include: draftInclude,
    });
    return this.decorateDraft(created);
  }

  async findCourseDraftTree(id: number) {
    const draft = await prisma.studioCourseDraft.findFirst({ where: { id, deletedAt: null }, include: draftInclude });
    if (!draft) throw new HttpError(404, '草稿课程不存在');
    return this.decorateDraft(draft);
  }

  async updateCourseDraft(id: number, input: UpdateStudioCourseDraftInput) {
    await this.assertDraftExists(id);
    if (input.categoryId !== undefined) await this.assertCategoryExists(input.categoryId);
    if (input.publishedCourseId !== undefined) await this.assertCourseExists(input.publishedCourseId);
    const updated = await prisma.studioCourseDraft.update({
      where: { id },
      data: {
        title: input.title,
        description: input.description,
        coverKey: input.coverKey,
        categoryId: input.categoryId === null ? null : input.categoryId,
        publishedCourseId: input.publishedCourseId === null ? null : input.publishedCourseId,
      },
      include: draftInclude,
    });
    return this.decorateDraft(updated);
  }

  async removeCourseDraft(id: number) {
    await this.assertDraftExists(id);
    await prisma.studioCourseDraft.update({ where: { id }, data: { deletedAt: new Date() } });
    return { success: true };
  }

  async createChapterDraft(input: CreateStudioChapterDraftInput) {
    await this.assertDraftExists(input.courseDraftId);
    return prisma.studioChapterDraft.create({
      data: {
        title: input.title,
        description: input.description,
        order: input.order,
        courseDraftId: input.courseDraftId,
      },
    });
  }

  async updateChapterDraft(id: number, input: UpdateStudioChapterDraftInput) {
    await this.assertChapterExists(id);
    return prisma.studioChapterDraft.update({ where: { id }, data: input });
  }

  async removeChapterDraft(id: number) {
    await this.assertChapterExists(id);
    await prisma.studioChapterDraft.update({ where: { id }, data: { deletedAt: new Date() } });
    return { success: true };
  }

  async createSentenceDraft(input: CreateStudioSentenceDraftInput) {
    await this.assertChapterExists(input.chapterDraftId);
    return prisma.studioSentenceDraft.create({
      data: {
        englishText: input.englishText,
        chineseText: input.chineseText,
        audioUrl: input.audioUrl,
        phonetics: input.phonetics as unknown as Prisma.InputJsonValue | undefined,
        keyPhrases: input.keyPhrases as unknown as Prisma.InputJsonValue | undefined,
        aiStatus: input.aiStatus ?? 'idle',
        aiError: input.aiError,
        order: input.order,
        chapterDraftId: input.chapterDraftId,
        chunks: {
          create: (input.chunks ?? []).map((chunk, index) => ({
            text: chunk.text,
            meaning: chunk.meaning,
            order: chunk.order ?? index,
          })),
        },
        knowledgePoints: {
          create: (input.knowledgePoints ?? []).map((point, index) => ({
            type: point.type,
            title: point.title,
            content: point.content,
            meta: point.meta as unknown as Prisma.InputJsonValue | undefined,
            order: point.order ?? index,
          })),
        },
      },
      include: {
        chunks: { orderBy: [{ order: 'asc' }, { id: 'asc' }] },
        knowledgePoints: { orderBy: [{ order: 'asc' }, { id: 'asc' }] },
      },
    });
  }

  async updateSentenceDraft(id: number, input: UpdateStudioSentenceDraftInput) {
    await this.assertSentenceExists(id);
    return prisma.$transaction(async (tx) => {
      if (input.chunks) {
        await tx.studioSentenceChunk.deleteMany({ where: { sentenceDraftId: id } });
      }
      if (input.knowledgePoints) {
        await tx.studioKnowledgePoint.deleteMany({ where: { sentenceDraftId: id } });
      }
      const updated = await tx.studioSentenceDraft.update({
        where: { id },
        data: {
          englishText: input.englishText,
          chineseText: input.chineseText,
          audioUrl: input.audioUrl,
          phonetics: input.phonetics === undefined ? undefined : (input.phonetics as unknown as Prisma.InputJsonValue),
          keyPhrases: input.keyPhrases === undefined ? undefined : (input.keyPhrases as unknown as Prisma.InputJsonValue),
          aiStatus: input.aiStatus,
          aiError: input.aiError,
          order: input.order,
          chunks: input.chunks
            ? {
                create: input.chunks.map((chunk, index) => ({
                  text: chunk.text,
                  meaning: chunk.meaning,
                  order: chunk.order ?? index,
                })),
              }
            : undefined,
          knowledgePoints: input.knowledgePoints
            ? {
                create: input.knowledgePoints.map((point, index) => ({
                  type: point.type,
                  title: point.title,
                  content: point.content,
                  meta: point.meta as unknown as Prisma.InputJsonValue | undefined,
                  order: point.order ?? index,
                })),
              }
            : undefined,
        },
        include: {
          chunks: { orderBy: [{ order: 'asc' }, { id: 'asc' }] },
          knowledgePoints: { orderBy: [{ order: 'asc' }, { id: 'asc' }] },
        },
      });
      return updated;
    });
  }

  async removeSentenceDraft(id: number) {
    await this.assertSentenceExists(id);
    await prisma.studioSentenceDraft.update({ where: { id }, data: { deletedAt: new Date() } });
    return { success: true };
  }

  async createStoryDraft(input: CreateStudioStoryDraftInput) {
    await this.assertChapterExists(input.chapterDraftId);
    return prisma.studioStoryDraft.create({
      data: {
        chapterDraftId: input.chapterDraftId,
        title: input.title,
        englishContent: input.englishContent,
        chineseContent: input.chineseContent,
        targetWords: input.targetWords as unknown as Prisma.InputJsonValue | undefined,
        status: input.status ?? 'draft',
        insertedAsSentences: input.insertedAsSentences ?? false,
      },
    });
  }

  async updateStoryDraft(id: number, input: UpdateStudioStoryDraftInput) {
    await this.assertStoryExists(id);
    return prisma.studioStoryDraft.update({
      where: { id },
      data: {
        title: input.title,
        englishContent: input.englishContent,
        chineseContent: input.chineseContent,
        targetWords: input.targetWords === undefined ? undefined : (input.targetWords as unknown as Prisma.InputJsonValue),
        status: input.status,
        insertedAsSentences: input.insertedAsSentences,
      },
    });
  }

  async removeStoryDraft(id: number) {
    await this.assertStoryExists(id);
    await prisma.studioStoryDraft.update({ where: { id }, data: { deletedAt: new Date() } });
    return { success: true };
  }

  async previewPublish(id: number) {
    const draft = await this.findCourseDraftTree(id);
    const chapterCount = draft.chapters.length;
    const sentenceCount = draft.chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0);
    const storyCount = draft.chapters.reduce((sum, chapter) => sum + chapter.stories.length, 0);
    const withChunks = draft.chapters.reduce(
      (sum, chapter) => sum + chapter.sentences.filter((sentence) => sentence.chunks.length > 0).length,
      0,
    );
    const withoutChunks = Math.max(sentenceCount - withChunks, 0);
    const published = draft.publishedCourseId
      ? await prisma.course.findFirst({
          where: { id: draft.publishedCourseId, deletedAt: null },
          include: {
            chapters: {
              where: { deletedAt: null },
              include: { sentences: { where: { deletedAt: null }, select: { id: true } } },
            },
          },
        })
      : null;

    return {
      draftCourseId: draft.id,
      title: draft.title,
      status: draft.status,
      publishedCourseId: draft.publishedCourseId,
      publishedCourseTitle: published?.title ?? null,
      counts: { chapterCount, sentenceCount, storyCount },
      chunkCoverage: {
        totalSentenceCount: sentenceCount,
        withChunkCount: withChunks,
        withoutChunkCount: withoutChunks,
        coverageRatio: sentenceCount ? Number((withChunks / sentenceCount).toFixed(4)) : 0,
      },
      diff: {
        currentChapterCount: published?.chapters.length ?? 0,
        currentSentenceCount: published?.chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0) ?? 0,
        nextChapterCount: chapterCount,
        nextSentenceCount: sentenceCount,
      },
      checklist: {
        missingChineseCount: draft.chapters.reduce(
          (sum, chapter) => sum + chapter.sentences.filter((sentence) => !sentence.chineseText?.trim()).length,
          0,
        ),
        missingChunkCount: withoutChunks,
      },
    };
  }

  async publishCourseDraft(id: number) {
    const draft = await prisma.studioCourseDraft.findFirst({ where: { id, deletedAt: null }, include: draftInclude });
    if (!draft) throw new HttpError(404, '草稿课程不存在');

    const publishedCourse = draft.publishedCourseId
      ? await prisma.course.findFirst({ where: { id: draft.publishedCourseId, deletedAt: null } })
      : null;

    return prisma.$transaction(async (tx) => {
      let courseId = publishedCourse?.id;

      if (courseId) {
        await tx.course.update({
          where: { id: courseId },
          data: {
            title: draft.title,
            description: draft.description,
            coverKey: draft.coverKey,
            categoryId: draft.categoryId,
          },
        });

        const oldChapters = await tx.chapter.findMany({ where: { courseId, deletedAt: null }, select: { id: true } });
        if (oldChapters.length) {
          const ids = oldChapters.map((chapter) => chapter.id);
          await tx.sentence.updateMany({ where: { chapterId: { in: ids }, deletedAt: null }, data: { deletedAt: new Date() } });
          await tx.chapter.updateMany({ where: { id: { in: ids }, deletedAt: null }, data: { deletedAt: new Date() } });
        }
      } else {
        const createdCourse = await tx.course.create({
          data: {
            title: draft.title,
            description: draft.description,
            coverKey: draft.coverKey,
            categoryId: draft.categoryId,
          },
        });
        courseId = createdCourse.id;
      }

      for (const chapter of draft.chapters) {
        const createdChapter = await tx.chapter.create({
          data: {
            title: chapter.title,
            description: chapter.description,
            order: chapter.order,
            courseId,
          },
        });

        for (const sentence of chapter.sentences) {
          await tx.sentence.create({
            data: {
              englishText: sentence.englishText,
              chineseText: sentence.chineseText,
              audioUrl: sentence.audioUrl,
              order: sentence.order,
              chapterId: createdChapter.id,
              wordMeta: this.extractWordMetaFromPhonetics(sentence.phonetics) as unknown as Prisma.InputJsonValue,
              practiceUnits: this.buildPracticeUnits(sentence) as unknown as Prisma.InputJsonValue,
            },
          });
        }
      }

      await tx.studioCourseDraft.update({
        where: { id: draft.id },
        data: {
          status: 'published',
          publishedCourseId: courseId,
          updatedAt: new Date(),
        },
      });

      return { success: true, courseId, courseTitle: draft.title };
    });
  }

  async importFormattedText(body: StudioImportFormatBody) {
    await this.assertChapterExists(body.chapterDraftId);
    const pairs = this.parseBilingualPairs(body.text);
    if (!pairs.length) throw new HttpError(400, '未识别到可导入的中英对照句子');

    const existingCount = await prisma.studioSentenceDraft.count({ where: { chapterDraftId: body.chapterDraftId, deletedAt: null } });
    const created = await prisma.$transaction(
      pairs.map((pair, index) =>
        prisma.studioSentenceDraft.create({
          data: {
            chapterDraftId: body.chapterDraftId,
            englishText: pair.englishText,
            chineseText: pair.chineseText,
            importSource: 'formatted_import',
            order: existingCount + index,
          },
          include: {
            chunks: { orderBy: [{ order: 'asc' }, { id: 'asc' }] },
            knowledgePoints: { orderBy: [{ order: 'asc' }, { id: 'asc' }] },
          },
        }),
      ),
    );

    return { importedCount: created.length, sentences: created };
  }

  async generateSentenceChunks(body: StudioSentenceChunksBody) {
    const content = await this.generateJson(
      '你是英语教学中的句子拆分助手。请把英文句子拆分成适合学习的语块 chunks，只返回 JSON 对象。JSON 结构: {"chunks":[{"text":"","meaning":""}]}。不要生成额外句子。',
      `英文句子：${body.englishText}`,
    );
    const parsed = this.parseJson<{ chunks?: Array<{ text?: string; meaning?: string }> }>(content);
    const chunks = (parsed.chunks ?? [])
      .map((chunk, index) => ({
        text: String(chunk.text || '').trim(),
        meaning: String(chunk.meaning || '').trim() || undefined,
        order: index,
      }))
      .filter((chunk) => chunk.text);

    return { chunks: chunks.length ? chunks : this.fallbackChunks(body.englishText) };
  }

  async generateKnowledgePoints(body: StudioKnowledgePointsBody) {
    const content = await this.generateJson(
      '你是英语教研助手。请解析句子的语法要点、重点词组、搭配或句型，只返回 JSON 对象。JSON 结构: {"knowledgePoints":[{"type":"usage","title":"","content":""}]}。不要写成教学讲义。',
      `英文句子：${body.englishText}\n中文释义：${body.chineseText || ''}`,
    );
    const parsed = this.parseJson<{ knowledgePoints?: Array<{ type?: string; title?: string; content?: string; meta?: Record<string, unknown> }> }>(content);
    const knowledgePoints = (parsed.knowledgePoints ?? [])
      .map((point, index) => ({
        type: String(point.type || 'usage').trim() || 'usage',
        title: String(point.title || '').trim(),
        content: String(point.content || '').trim(),
        meta: point.meta,
        order: index,
      }))
      .filter((point) => point.title && point.content);

    return { knowledgePoints };
  }

  async generateLanguageInfo(body: StudioLanguageInfoBody) {
    const content = await this.generateJson(
      '你是英语教学数据助手。请一次性返回严格 JSON：{"chineseText":"","phonetics":{"wordMeta":[{"word":"","usPhonetic":"","ukPhonetic":"","pos":"","meaning":""}]},"keyPhrases":[{"text":"","meaning":"","type":"phrase_word"}],"chunks":[{"text":"","meaning":""}],"knowledgePoints":[{"type":"usage","title":"","content":""}]}。要求：翻译自然；wordMeta 按单词拆分；chunks 只拆原句；knowledgePoints 只做解析。',
      `英文句子：${body.englishText}`,
    );
    const parsed = this.parseJson<{
      chineseText?: string;
      phonetics?: { wordMeta?: Array<Record<string, unknown>> };
      keyPhrases?: Array<Record<string, unknown>>;
      chunks?: Array<{ text?: string; meaning?: string }>;
      knowledgePoints?: Array<{ type?: string; title?: string; content?: string; meta?: Record<string, unknown> }>;
    }>(content);

    return {
      chineseText: String(parsed.chineseText || '').trim(),
      phonetics: {
        wordMeta: Array.isArray(parsed.phonetics?.wordMeta) ? parsed.phonetics?.wordMeta : [],
      },
      keyPhrases: Array.isArray(parsed.keyPhrases) ? parsed.keyPhrases : [],
      chunks: (parsed.chunks ?? [])
        .map((chunk, index) => ({ text: String(chunk.text || '').trim(), meaning: String(chunk.meaning || '').trim() || undefined, order: index }))
        .filter((chunk) => chunk.text),
      knowledgePoints: (parsed.knowledgePoints ?? [])
        .map((point, index) => ({
          type: String(point.type || 'usage').trim() || 'usage',
          title: String(point.title || '').trim(),
          content: String(point.content || '').trim(),
          meta: point.meta,
          order: index,
        }))
        .filter((point) => point.title && point.content),
    };
  }

  async generateStory(body: StudioStoryBody) {
    await this.assertChapterExists(body.chapterDraftId);
    const content = await this.generateJson(
      '你是少儿英语教研助手。请基于目标单词生成一个简短有趣的小故事，只返回 JSON：{"title":"","englishContent":"","chineseContent":""}。英文内容适合做句子练习。',
      `目标单词：${body.targetWords.join(', ')}\n标题偏好：${body.title || ''}`,
    );
    const parsed = this.parseJson<{ title?: string; englishContent?: string; chineseContent?: string }>(content);
    return prisma.studioStoryDraft.create({
      data: {
        chapterDraftId: body.chapterDraftId,
        title: String(parsed.title || body.title || '趣味故事').trim(),
        englishContent: String(parsed.englishContent || '').trim(),
        chineseContent: String(parsed.chineseContent || '').trim() || undefined,
        targetWords: body.targetWords as unknown as Prisma.InputJsonValue,
        aiSource: env.openaiModel,
        aiGeneratedAt: new Date(),
      },
    });
  }

  private async generateJson(system: string, user: string) {
    try {
      const completion = await getClient().chat.completions.create({
        model: env.openaiModel,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
        max_tokens: 4096,
      } as any);
      const content = completion.choices?.[0]?.message?.content?.trim() || '';
      if (!content) throw new HttpError(502, '模型未返回内容');
      return content;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      throw new HttpError(502, `OpenAI SDK请求失败: ${message}`);
    }
  }

  private parseJson<T>(content: string): T {
    try {
      return JSON.parse(content) as T;
    } catch {
      throw new HttpError(502, 'AI返回格式错误，无法解析JSON');
    }
  }

  private parseBilingualPairs(text: string) {
    const normalized = text.replace(/\r\n/g, '\n').trim();
    const tabPairs = normalized
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split(/\t+/))
      .filter((parts) => parts.length >= 2)
      .map((parts) => ({ englishText: parts[0].trim(), chineseText: parts.slice(1).join(' ').trim() }))
      .filter((pair) => pair.englishText && pair.chineseText);
    if (tabPairs.length) return tabPairs;

    const blocks = normalized.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
    const pairs: Array<{ englishText: string; chineseText: string }> = [];

    for (const block of blocks) {
      const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
      if (lines.length >= 2) {
        pairs.push({ englishText: lines[0], chineseText: lines.slice(1).join(' ') });
      }
    }
    if (pairs.length) return pairs;

    const lines = normalized.split('\n').map((line) => line.trim()).filter(Boolean);
    for (let index = 0; index < lines.length - 1; index += 2) {
      pairs.push({ englishText: lines[index], chineseText: lines[index + 1] });
    }
    return pairs.filter((pair) => pair.englishText && pair.chineseText);
  }

  private fallbackChunks(englishText: string) {
    const parts = englishText
      .split(/\s+(and|but|or|because|when|if|that)\s+/i)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length <= 1) {
      return [{ text: englishText.trim(), meaning: undefined, order: 0 }];
    }
    return parts.map((text, index) => ({ text, meaning: undefined, order: index }));
  }

  private extractWordMeta(value: unknown) {
    return Array.isArray(value) ? value : [];
  }

  private extractPracticeUnits(value: unknown) {
    return Array.isArray(value) ? value : [];
  }

  private extractChunks(practiceUnits: Array<Record<string, unknown>>) {
    return practiceUnits
      .filter((item) => item.type === 'chunk' || item.type === 'combo_chunk')
      .map((item) => ({ text: String(item.text || '').trim(), meaning: String((item.meta as any)?.meaning || '').trim() || undefined }))
      .filter((item) => item.text);
  }

  private extractKeyPhrases(practiceUnits: Array<Record<string, unknown>>) {
    return practiceUnits.filter((item) => item.type === 'phrase_word').map((item) => ({
      text: String(item.text || '').trim(),
      meaning: String((item.meta as any)?.meaning || '').trim() || undefined,
      type: 'phrase_word',
    }));
  }

  private extractWordMetaFromPhonetics(value: unknown) {
    if (!value || typeof value !== 'object') return [];
    const wordMeta = (value as Record<string, unknown>).wordMeta;
    return Array.isArray(wordMeta) ? wordMeta : [];
  }

  private buildPracticeUnits(sentence: DraftTree['chapters'][number]['sentences'][number]) {
    const sentenceText = sentence.englishText.trim();
    const base: Array<Record<string, unknown>> = [
      {
        type: 'sentence',
        text: sentenceText,
        answerText: sentenceText,
        order: 0,
        meta: { chineseText: sentence.chineseText || undefined },
      },
    ];
    const chunks = sentence.chunks.map((chunk, index) => ({
      type: 'chunk',
      text: chunk.text,
      answerText: chunk.text,
      order: index + 1,
      meta: { meaning: chunk.meaning || undefined, chineseText: sentence.chineseText || undefined },
    }));
    const phrases = Array.isArray(sentence.keyPhrases)
      ? sentence.keyPhrases.map((phrase, index) => ({
          type: 'phrase_word',
          text: String((phrase as any).text || '').trim(),
          answerText: String((phrase as any).text || '').trim(),
          order: chunks.length + index + 1,
          meta: {
            meaning: String((phrase as any).meaning || '').trim() || undefined,
            chineseText: sentence.chineseText || undefined,
          },
        })).filter((item) => item.text)
      : [];
    return [...base, ...chunks, ...phrases];
  }

  private async decorateDraft(draft: DraftTree) {
    const chapterCount = draft.chapters.length;
    const sentenceCount = draft.chapters.reduce((sum, chapter) => sum + chapter.sentences.length, 0);
    const storyCount = draft.chapters.reduce((sum, chapter) => sum + chapter.stories.length, 0);
    return {
      ...(await this.attachCoverUrl(draft)),
      chapterCount,
      sentenceCount,
      storyCount,
      stats: { chapterCount, sentenceCount, storyCount },
    };
  }

  private async attachCoverUrl<T extends { coverKey?: string | null }>(draft: T) {
    if (!draft.coverKey) return { ...draft, coverUrl: null };
    return { ...draft, coverUrl: await this.storageService.getSignedObjectUrl(draft.coverKey) };
  }

  private async assertCategoryExists(categoryId?: number | null) {
    if (!categoryId) return;
    const category = await prisma.courseCategory.findFirst({ where: { id: categoryId, deletedAt: null }, select: { id: true } });
    if (!category) throw new HttpError(404, '课程分类不存在');
  }

  private async assertCourseExists(courseId?: number | null) {
    if (!courseId) return;
    const course = await prisma.course.findFirst({ where: { id: courseId, deletedAt: null }, select: { id: true } });
    if (!course) throw new HttpError(404, '正式课程不存在');
  }

  private async assertDraftExists(id: number) {
    const draft = await prisma.studioCourseDraft.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!draft) throw new HttpError(404, '草稿课程不存在');
  }

  private async assertChapterExists(id: number) {
    const chapter = await prisma.studioChapterDraft.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!chapter) throw new HttpError(404, '草稿章节不存在');
  }

  private async assertSentenceExists(id: number) {
    const sentence = await prisma.studioSentenceDraft.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!sentence) throw new HttpError(404, '草稿句子不存在');
  }

  private async assertStoryExists(id: number) {
    const story = await prisma.studioStoryDraft.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!story) throw new HttpError(404, '草稿故事不存在');
  }
}
