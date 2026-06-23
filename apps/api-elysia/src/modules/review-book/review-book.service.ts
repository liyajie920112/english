import type {
  AddReviewFavoriteSentenceInput,
  AddReviewFavoriteWordInput,
  ClearReviewBookInput,
  RecordReviewSentenceByPublicIdInput,
  RecordReviewSentenceInput,
  RecordReviewWordInput,
  ReviewBookLibraryQuery,
  ReviewBookTodayQuery,
  SubmitReviewPracticeInput,
  SubmitReviewItemInput,
  SyncReviewPracticeTimeInput,
} from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { PracticeUsageService, calculatePracticeTimeDelta } from '../practice-usage/practice-usage.service';
import { buildReviewPracticeQuestions } from './review-practice-builder';
import { partitionTodayReviewItems } from './review-today-state';

const SHANGHAI_TZ = 'Asia/Shanghai';
const DAILY_LIMIT = 20;
const SRS_STEP_MINUTES = [10, 24 * 60, 2 * 24 * 60, 4 * 24 * 60, 7 * 24 * 60, 15 * 24 * 60] as const;

const MEMORY_STAGE_LABELS = ['初记', '次日', '巩固', '深化', '稳定', '长期'] as const;

type ReviewItemType = 'sentence' | 'word';
type ReviewSourceType = 'wrong_sentence' | 'wrong_word' | 'fav_sentence' | 'fav_word';

export class ReviewBookService {
  private readonly practiceUsageService = new PracticeUsageService();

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
        select: { id: true, itemIds: true, practiceSeconds: true },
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
      select: { id: true, itemIds: true, practiceSeconds: true },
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
    const dayKey = this.getShanghaiDayKey(new Date());

    const filtered = items.filter((item) => {
      if (query.itemType && item.itemType !== query.itemType) return false;
      if (query.sourceType && item.sourceType !== query.sourceType) return false;
      return true;
    });

    const { completed, remaining } = partitionTodayReviewItems(filtered, dayKey);
    const doneCount = completed.length;

    return {
      summary: {
        total: filtered.length,
        dueCount: remaining.length,
        doneCount,
        remainingCount: remaining.length,
        completionRate: filtered.length ? Math.round((doneCount / filtered.length) * 100) : 0,
        dailyLimit: DAILY_LIMIT,
      },
      items: remaining.map((item) => ({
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

  async getPractice(userId: number) {
    const plan = await this.syncTodayPlan(userId);
    const dayKey = this.getShanghaiDayKey(new Date());
    const planItemIds = this.normalizePlanItemIds(plan.itemIds);
    if (!planItemIds.length) {
      return { planDayKey: dayKey, practiceSeconds: plan.practiceSeconds, itemCount: 0, questions: [] };
    }

    const items = await prisma.userReviewItem.findMany({
      where: { userId, id: { in: planItemIds }, status: 'active' },
      include: {
        sentence: {
          select: {
            publicId: true,
            englishText: true,
            chineseText: true,
            audioUrl: true,
            analysis: true,
            wordMeta: true,
            learningUnits: true,
            grammarUnits: true,
            teachingNotes: true,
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
    const order = new Map(planItemIds.map((id, index) => [id, index]));
    const remainingItems = items
      .filter((item) => !item.lastReviewedAt || this.getShanghaiDayKey(item.lastReviewedAt) !== dayKey)
      .sort((a, b) => (order.get(a.id) ?? 9999) - (order.get(b.id) ?? 9999));

    return {
      planDayKey: dayKey,
      practiceSeconds: plan.practiceSeconds,
      itemCount: remainingItems.length,
      questions: buildReviewPracticeQuestions(remainingItems),
    };
  }

  async submitPractice(userId: number, dto: SubmitReviewPracticeInput) {
    const currentDayKey = this.getShanghaiDayKey(new Date());
    if (dto.planDayKey !== currentDayKey) throw new HttpError(400, '复习计划已过期，请刷新后重试');

    return prisma.$transaction(async (tx) => {
      const plan = await tx.userReviewDailyPlan.findUnique({
        where: { userId_dayKey: { userId, dayKey: dto.planDayKey } },
        select: { itemIds: true },
      });
      if (!plan) throw new HttpError(404, '今日复习计划不存在');
      const planItemIds = new Set(this.normalizePlanItemIds(plan.itemIds));
      const uniqueResults = Array.from(new Map(dto.results.map((result) => [result.reviewItemId, result])).values());
      if (uniqueResults.some((result) => !planItemIds.has(result.reviewItemId))) {
        throw new HttpError(400, '提交内容不属于今日复习计划');
      }

      const items = await tx.userReviewItem.findMany({
        where: { userId, id: { in: uniqueResults.map((result) => result.reviewItemId) }, status: 'active' },
      });
      if (items.length !== uniqueResults.length) throw new HttpError(404, '部分复习项不存在');

      let submittedCount = 0;
      let skippedCount = 0;
      const now = new Date();
      for (const result of uniqueResults) {
        const item = items.find((entry) => entry.id === result.reviewItemId);
        if (!item) continue;
        if (item.lastReviewedAt && this.getShanghaiDayKey(item.lastReviewedAt) === dto.planDayKey) {
          skippedCount += 1;
          continue;
        }
        const passed = result.result === 'pass';
        const nextStep = passed ? this.sanitizeStep(item.srsStep + 1) : 0;
        await tx.userReviewItem.update({
          where: { id: item.id },
          data: {
            srsStep: nextStep,
            nextReviewAt: this.addMinutes(now, SRS_STEP_MINUTES[nextStep]),
            lastReviewedAt: now,
            reviewCount: { increment: 1 },
            passCount: passed ? { increment: 1 } : undefined,
            failCount: passed ? undefined : { increment: 1 },
          },
        });
        submittedCount += 1;
      }

      return { success: true, submittedCount, skippedCount };
    }, { isolationLevel: 'Serializable' });
  }

  async syncPracticeTime(userId: number, dto: SyncReviewPracticeTimeInput) {
    const currentDayKey = this.getShanghaiDayKey(new Date());
    if (dto.planDayKey !== currentDayKey) throw new HttpError(400, '复习计划已过期，请刷新后重试');

    return prisma.$transaction(async (tx) => {
      const plan = await tx.userReviewDailyPlan.findUnique({
        where: { userId_dayKey: { userId, dayKey: dto.planDayKey } },
        select: { id: true, practiceSeconds: true },
      });
      if (!plan) throw new HttpError(404, '今日复习计划不存在');
      const addedSeconds = calculatePracticeTimeDelta(plan.practiceSeconds, dto.totalPracticeSeconds);
      await this.practiceUsageService.consume(tx, userId, addedSeconds);
      if (addedSeconds > 0) {
        await tx.userReviewDailyPlan.update({
          where: { id: plan.id },
          data: { practiceSeconds: dto.totalPracticeSeconds },
        });
      }
      return {
        success: true,
        practiceSeconds: Math.max(plan.practiceSeconds, dto.totalPracticeSeconds),
        addedSeconds,
      };
    }, { isolationLevel: 'Serializable' });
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

  async clearByFilter(userId: number, input: ClearReviewBookInput) {
    const categoryWhere: Prisma.UserReviewItemWhereInput =
      input.category === 'wrong'
        ? { sourceType: { in: ['wrong_sentence', 'wrong_word'] } }
        : input.category === 'fav_sentence'
          ? { sourceType: 'fav_sentence' }
          : input.category === 'fav_word'
            ? { sourceType: 'fav_word' }
            : {};
    const keyword = input.keyword?.trim();
    const dueIds = input.dueToday
      ? partitionTodayReviewItems(await this.getTodayItems(userId), this.getShanghaiDayKey(new Date())).remaining.map((item) => item.id)
      : [];
    const where: Prisma.UserReviewItemWhereInput = {
      userId,
      status: 'active',
      ...categoryWhere,
      ...(input.dueToday ? { id: { in: dueIds.length ? dueIds : [-1] } } : {}),
      ...(input.coursePublicId
        ? input.coursePublicId === 'uncategorized'
          ? { sentence: null }
          : { sentence: { chapter: { course: { publicId: input.coursePublicId } } } }
        : {}),
      ...(keyword
        ? {
            OR: [
              { targetText: { contains: keyword, mode: 'insensitive' } },
              { targetMeaning: { contains: keyword, mode: 'insensitive' } },
              { sentence: { englishText: { contains: keyword, mode: 'insensitive' } } },
              { sentence: { chineseText: { contains: keyword, mode: 'insensitive' } } },
              { sentence: { chapter: { title: { contains: keyword, mode: 'insensitive' } } } },
              { sentence: { chapter: { course: { title: { contains: keyword, mode: 'insensitive' } } } } },
            ],
          }
        : {}),
    };
    const result = await prisma.userReviewItem.updateMany({
      where,
      data: { status: 'archived' },
    });
    return { success: true, clearedCount: result.count };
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

  async findByUser(userId: number, query: ReviewBookLibraryQuery) {
    const todayItems = await this.getTodayItems(userId);
    const dayKey = this.getShanghaiDayKey(new Date());
    const { remaining } = partitionTodayReviewItems(todayItems, dayKey);
    const dueIds = remaining.map((item) => item.id);
    const dueIdSet = new Set(dueIds);
    const categoryWhere: Prisma.UserReviewItemWhereInput =
      query.category === 'wrong'
        ? { sourceType: { in: ['wrong_sentence', 'wrong_word'] } }
        : query.category === 'fav_sentence'
          ? { sourceType: 'fav_sentence' }
          : query.category === 'fav_word'
            ? { sourceType: 'fav_word' }
            : {};
    const keyword = query.keyword?.trim();
    const baseWhere: Prisma.UserReviewItemWhereInput = {
      userId,
      status: 'active',
      ...categoryWhere,
      ...(query.dueToday ? { id: { in: dueIds.length ? dueIds : [-1] } } : {}),
      ...(keyword
        ? {
            OR: [
              { targetText: { contains: keyword, mode: 'insensitive' } },
              { targetMeaning: { contains: keyword, mode: 'insensitive' } },
              { sentence: { englishText: { contains: keyword, mode: 'insensitive' } } },
              { sentence: { chineseText: { contains: keyword, mode: 'insensitive' } } },
              { sentence: { chapter: { title: { contains: keyword, mode: 'insensitive' } } } },
              { sentence: { chapter: { course: { title: { contains: keyword, mode: 'insensitive' } } } } },
            ],
          }
        : {}),
    };
    const where: Prisma.UserReviewItemWhereInput = {
      ...baseWhere,
      ...(query.coursePublicId
        ? query.coursePublicId === 'uncategorized'
          ? { sentence: null }
          : { sentence: { chapter: { course: { publicId: query.coursePublicId } } } }
        : {}),
    };
    const tomorrowStart = new Date();
    tomorrowStart.setHours(24, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrowStart);
    tomorrowEnd.setHours(24, 0, 0, 0);

    const [total, items, facetItems, totalRecords, tomorrowCount] = await Promise.all([
      prisma.userReviewItem.count({ where }),
      prisma.userReviewItem.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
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
      }),
      prisma.userReviewItem.findMany({
        where: baseWhere,
        select: {
          id: true,
          sentence: {
            select: {
              chapter: {
                select: {
                  title: true,
                  course: { select: { publicId: true, title: true } },
                },
              },
            },
          },
        },
      }),
      prisma.userReviewItem.count({ where: { userId, status: 'active' } }),
      prisma.userReviewItem.count({
        where: {
          userId,
          status: 'active',
          nextReviewAt: { gte: tomorrowStart, lt: tomorrowEnd },
        },
      }),
    ]);

    const courseMap = new Map<string, {
      key: string;
      title: string;
      subtitle: string;
      coverUrl: string | null;
      count: number;
      dueCount: number;
    }>();
    for (const item of facetItems) {
      const course = item.sentence?.chapter.course;
      const key = course?.publicId || 'uncategorized';
      const current = courseMap.get(key);
      if (current) {
        current.count += 1;
        if (dueIdSet.has(item.id)) current.dueCount += 1;
        continue;
      }
      courseMap.set(key, {
        key,
        title: course?.title || '未关联课程',
        subtitle: item.sentence?.chapter.title || '独立复习内容',
        coverUrl: null,
        count: 1,
        dueCount: dueIdSet.has(item.id) ? 1 : 0,
      });
    }

    const mappedItems = items.map((item) => ({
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
        }));
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));

    return {
      items: mappedItems,
      pagination: {
        page: Math.min(query.page, totalPages),
        pageSize: query.pageSize,
        total,
        totalPages,
      },
      courseFacets: [...courseMap.values()].sort((a, b) => b.count - a.count),
      totalRecords,
      tomorrowCount,
    };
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
