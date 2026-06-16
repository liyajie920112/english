import type {
  AddReviewFavoriteSentenceInput,
  AddReviewFavoriteWordInput,
  RecordReviewSentenceByPublicIdInput,
  RecordReviewSentenceInput,
  RecordReviewWordInput,
  ReviewBookTodayQuery,
  SubmitReviewItemInput,
} from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

const SHANGHAI_TZ = 'Asia/Shanghai';
const DAILY_LIMIT = 20;
const SRS_STEP_MINUTES = [10, 24 * 60, 2 * 24 * 60, 4 * 24 * 60, 7 * 24 * 60, 15 * 24 * 60] as const;

const MEMORY_STAGE_LABELS = ['初记', '次日', '巩固', '深化', '稳定', '长期'] as const;

type ReviewItemType = 'sentence' | 'word';
type ReviewSourceType = 'wrong_sentence' | 'wrong_word' | 'fav_sentence' | 'fav_word';

export class ReviewBookService {
  private getShanghaiDayKey(date: Date) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: SHANGHAI_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }

  private addMinutes(date: Date, minutes: number) {
    return new Date(date.getTime() + minutes * 60 * 1000);
  }

  private sanitizeStep(step: number) {
    return Math.max(0, Math.min(SRS_STEP_MINUTES.length - 1, step));
  }

  private buildReviewItemPayload(input: {
    itemType: ReviewItemType;
    sourceType: ReviewSourceType;
    targetText: string;
    targetMeaning?: string | null;
    sentenceId?: number | null;
    dueNow?: boolean;
  }) {
    return {
      itemType: input.itemType,
      sourceType: input.sourceType,
      targetText: input.targetText.trim(),
      targetMeaning: input.targetMeaning?.trim() || null,
      sentenceId: input.sentenceId ?? null,
      status: 'active',
      srsStep: 0,
      nextReviewAt: input.dueNow ? new Date() : this.addMinutes(new Date(), SRS_STEP_MINUTES[0]),
    };
  }

  private normalizePlanItemIds(value: Prisma.JsonValue | null | undefined) {
    if (!Array.isArray(value)) return [] as number[];
    return value.filter((item): item is number => typeof item === 'number' && Number.isInteger(item) && item > 0);
  }

  private async findOrCreateReviewItem(
    tx: Prisma.TransactionClient,
    userId: number,
    input: {
      itemType: ReviewItemType;
      sourceType: ReviewSourceType;
      targetText: string;
      targetMeaning?: string | null;
      sentenceId?: number | null;
      dueNow?: boolean;
    },
  ) {
    const normalizedText = input.targetText.trim();
    if (!normalizedText) throw new HttpError(400, '复习文本不能为空');

    const where: Prisma.UserReviewItemWhereInput = {
      userId,
      itemType: input.itemType,
      sourceType: input.sourceType,
      sentenceId: input.sentenceId ?? null,
      targetText: normalizedText,
      status: 'active',
    };

    const existing = await tx.userReviewItem.findFirst({ where, select: { id: true, nextReviewAt: true } });
    if (existing) {
      return tx.userReviewItem.update({
        where: { id: existing.id },
        data: {
          targetMeaning: input.targetMeaning?.trim() || null,
          nextReviewAt: input.dueNow ? new Date() : undefined,
        },
      });
    }

    return tx.userReviewItem.create({
      data: {
        userId,
        ...this.buildReviewItemPayload(input),
      },
    });
  }

  private async syncTodayPlan(userId: number) {
    const now = new Date();
    const dayKey = this.getShanghaiDayKey(now);
    const dueItems = await prisma.userReviewItem.findMany({
      where: {
        userId,
        status: 'active',
        nextReviewAt: { lte: now },
      },
      orderBy: [{ nextReviewAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
      take: DAILY_LIMIT,
    });
    const dueItemIds = dueItems.map((item) => item.id);

    const existing = await prisma.userReviewDailyPlan.findUnique({
      where: { userId_dayKey: { userId, dayKey } },
      select: { id: true, itemIds: true },
    });
    if (!existing) {
      return prisma.userReviewDailyPlan.upsert({
        where: { userId_dayKey: { userId, dayKey } },
        update: { itemIds: dueItemIds },
        create: { userId, dayKey, itemIds: dueItemIds },
        select: { id: true, itemIds: true },
      });
    }

    const existingItemIds = this.normalizePlanItemIds(existing.itemIds);
    const activeExistingItems = existingItemIds.length
      ? await prisma.userReviewItem.findMany({
          where: { userId, id: { in: existingItemIds }, status: 'active' },
          select: { id: true },
        })
      : [];
    const activeExistingIdSet = new Set(activeExistingItems.map((item) => item.id));
    const preservedIds = existingItemIds.filter((id) => activeExistingIdSet.has(id));
    const nextIds = [
      ...preservedIds,
      ...dueItemIds.filter((id) => !activeExistingIdSet.has(id) && !preservedIds.includes(id)),
    ].slice(0, DAILY_LIMIT);

    return prisma.userReviewDailyPlan.upsert({
      where: { userId_dayKey: { userId, dayKey } },
      update: { itemIds: nextIds },
      create: { userId, dayKey, itemIds: nextIds },
      select: { id: true, itemIds: true },
    });
  }

  private async getTodayItems(userId: number) {
    const plan = await this.syncTodayPlan(userId);
    const planItemIds = this.normalizePlanItemIds(plan.itemIds);
    if (!planItemIds.length) return [];

    const items = await prisma.userReviewItem.findMany({
      where: { userId, id: { in: planItemIds }, status: 'active' },
      include: {
        sentence: {
          select: {
            publicId: true,
            englishText: true,
            chineseText: true,
            chapter: {
              select: {
                publicId: true,
                title: true,
                course: { select: { publicId: true, title: true } },
              },
            },
          },
        },
      },
    });

    const order = new Map(planItemIds.map((id, idx) => [id, idx]));
    return items.sort((a, b) => (order.get(a.id) ?? 9999) - (order.get(b.id) ?? 9999));
  }

  async getToday(userId: number, query: ReviewBookTodayQuery = {}) {
    const items = await this.getTodayItems(userId);

    const filtered = items.filter((item) => {
      if (query.itemType && item.itemType !== query.itemType) return false;
      if (query.sourceType && item.sourceType !== query.sourceType) return false;
      return true;
    });

    const doneCount = filtered.filter((item) => item.lastReviewedAt && item.lastReviewedAt >= this.startOfToday()).length;

    return {
      summary: {
        total: filtered.length,
        dueCount: filtered.length,
        doneCount,
        remainingCount: Math.max(0, filtered.length - doneCount),
        completionRate: filtered.length ? Math.round((doneCount / filtered.length) * 100) : 0,
        dailyLimit: DAILY_LIMIT,
      },
      items: filtered.map((item) => ({
        id: item.id,
        itemType: item.itemType,
        sourceType: item.sourceType,
        targetText: item.targetText,
        targetMeaning: item.targetMeaning,
        srsStep: item.srsStep,
        memoryStageLabel: MEMORY_STAGE_LABELS[this.sanitizeStep(item.srsStep)],
        nextReviewAt: item.nextReviewAt,
        lastReviewedAt: item.lastReviewedAt,
        reviewCount: item.reviewCount,
        passCount: item.passCount,
        failCount: item.failCount,
        sentence: item.sentence
          ? {
              publicId: item.sentence.publicId,
              englishText: item.sentence.englishText,
              chineseText: item.sentence.chineseText,
              chapter: item.sentence.chapter,
            }
          : null,
      })),
    };
  }

  private startOfToday() {
    const now = new Date();
    const key = this.getShanghaiDayKey(now);
    return new Date(`${key}T00:00:00+08:00`);
  }

  async submit(userId: number, dto: SubmitReviewItemInput) {
    const item = await prisma.userReviewItem.findFirst({ where: { id: dto.reviewItemId, userId, status: 'active' } });
    if (!item) throw new HttpError(404, '复习项不存在');

    const passed = dto.result === 'pass';
    const nextStep = passed ? this.sanitizeStep(item.srsStep + 1) : 0;
    const nextAt = this.addMinutes(new Date(), SRS_STEP_MINUTES[nextStep]);

    await prisma.userReviewItem.update({
      where: { id: item.id },
      data: {
        srsStep: nextStep,
        nextReviewAt: nextAt,
        lastReviewedAt: new Date(),
        reviewCount: { increment: 1 },
        passCount: passed ? { increment: 1 } : undefined,
        failCount: !passed ? { increment: 1 } : undefined,
      },
    });

    return { success: true, nextReviewAt: nextAt, nextStep };
  }

  async archive(userId: number, reviewItemId: number) {
    const item = await prisma.userReviewItem.findFirst({ where: { id: reviewItemId, userId } });
    if (!item) throw new HttpError(404, '复习项不存在');
    await prisma.userReviewItem.update({ where: { id: reviewItemId }, data: { status: 'archived' } });
    return { success: true };
  }

  async addFavoriteSentence(userId: number, dto: AddReviewFavoriteSentenceInput) {
    const sentence = await prisma.sentence.findFirst({
      where: {
        publicId: dto.sentencePublicId,
        deletedAt: null,
        chapter: { deletedAt: null, course: { deletedAt: null } },
      },
      select: { id: true, englishText: true, chineseText: true },
    });
    if (!sentence) throw new HttpError(404, '句子不存在');

    const item = await prisma.$transaction((tx) =>
      this.findOrCreateReviewItem(tx, userId, {
        itemType: 'sentence',
        sourceType: 'fav_sentence',
        sentenceId: sentence.id,
        targetText: sentence.englishText,
        targetMeaning: dto.chineseText || sentence.chineseText,
      }),
    );

    return { success: true, itemId: item.id };
  }

  async addFavoriteWord(userId: number, dto: AddReviewFavoriteWordInput) {
    const item = await prisma.$transaction((tx) =>
      this.findOrCreateReviewItem(tx, userId, {
        itemType: 'word',
        sourceType: 'fav_word',
        targetText: dto.word,
        targetMeaning: dto.meaning,
      }),
    );

    return { success: true, itemId: item.id };
  }

  async record(userId: number, dto: RecordReviewSentenceInput) {
    const sentence = await prisma.sentence.findFirst({
      where: {
        id: dto.sentenceId,
        deletedAt: null,
        chapter: { deletedAt: null, course: { deletedAt: null } },
      },
      select: { id: true, englishText: true, chineseText: true },
    });

    if (!sentence) throw new HttpError(404, '句子不存在');

    await prisma.$transaction(async (tx) => {
      await tx.userReviewSentence.upsert({
        where: {
          userId_sentenceId: {
            userId,
            sentenceId: dto.sentenceId,
          },
        },
        update: {
          wrongCount: Math.max(dto.wrongCount ?? 1, 1),
        },
        create: {
          userId,
          sentenceId: dto.sentenceId,
          wrongCount: Math.max(dto.wrongCount ?? 1, 1),
        },
      });

      await this.findOrCreateReviewItem(tx, userId, {
        itemType: 'sentence',
        sourceType: 'wrong_sentence',
        sentenceId: sentence.id,
        targetText: sentence.englishText,
        targetMeaning: sentence.chineseText,
        dueNow: true,
      });
    });

    await this.syncTodayPlan(userId);

    return { success: true };
  }

  async recordByPublicId(userId: number, dto: RecordReviewSentenceByPublicIdInput) {
    const sentence = await prisma.sentence.findFirst({
      where: {
        publicId: dto.sentencePublicId,
        deletedAt: null,
        chapter: {
          deletedAt: null,
          course: {
            deletedAt: null,
          },
        },
      },
      select: { id: true },
    });

    if (!sentence) throw new HttpError(404, '句子不存在');
    return this.record(userId, { sentenceId: sentence.id, wrongCount: dto.wrongCount });
  }

  async recordWord(userId: number, dto: RecordReviewWordInput) {
    const sentence = dto.sentencePublicId
      ? await prisma.sentence.findFirst({
          where: {
            publicId: dto.sentencePublicId,
            deletedAt: null,
            chapter: { deletedAt: null, course: { deletedAt: null } },
          },
          select: { id: true },
        })
      : null;

    const item = await prisma.$transaction((tx) =>
      this.findOrCreateReviewItem(tx, userId, {
        itemType: 'word',
        sourceType: 'wrong_word',
        targetText: dto.word,
        targetMeaning: dto.meaning,
        sentenceId: sentence?.id ?? null,
        dueNow: true,
      }),
    );

    await this.syncTodayPlan(userId);

    return { success: true, itemId: item.id };
  }

  async findByUser(userId: number) {
    return prisma.userReviewItem
      .findMany({
        where: {
          userId,
          status: 'active',
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          itemType: true,
          sourceType: true,
          targetText: true,
          targetMeaning: true,
          srsStep: true,
          nextReviewAt: true,
          lastReviewedAt: true,
          reviewCount: true,
          passCount: true,
          failCount: true,
          updatedAt: true,
          sentence: {
            select: {
              publicId: true,
              englishText: true,
              chineseText: true,
              chapter: {
                select: {
                  publicId: true,
                  title: true,
                  course: {
                    select: {
                      publicId: true,
                      title: true,
                    },
                  },
                },
              },
            },
          },
        },
      })
      .then((items) =>
        items.map((item) => ({
          id: item.id,
          itemType: item.itemType,
          sourceType: item.sourceType,
          targetText: item.targetText,
          targetMeaning: item.targetMeaning,
          srsStep: item.srsStep,
          nextReviewAt: item.nextReviewAt,
          lastReviewedAt: item.lastReviewedAt,
          reviewCount: item.reviewCount,
          passCount: item.passCount,
          failCount: item.failCount,
          updatedAt: item.updatedAt,
          sentence: item.sentence,
        })),
      );
  }

  async listAdminItems(query: { userId?: number; status?: 'active' | 'archived' }) {
    return prisma.userReviewItem.findMany({
      where: {
        ...(query.userId ? { userId: query.userId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        userId: true,
        itemType: true,
        sourceType: true,
        targetText: true,
        targetMeaning: true,
        status: true,
        srsStep: true,
        nextReviewAt: true,
        lastReviewedAt: true,
        reviewCount: true,
        passCount: true,
        failCount: true,
        updatedAt: true,
      },
      take: 1000,
    });
  }
}
