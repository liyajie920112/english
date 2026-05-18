import {
  type ChapterProgressQuery,
  type CompleteChapterPracticeByPublicIdInput,
  type CompleteChapterPracticeInput,
  type PracticeMode,
  type ResetChapterPracticeByPublicIdInput,
  type ResetChapterPracticeInput,
  type TouchChapterPracticeByPublicIdInput,
  type TouchChapterPracticeInput,
} from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

type ProgressTrackKey = 'translate' | 'translate_segmented' | 'dictation' | 'dictation_segmented' | 'listening' | 'puzzle';
type CompletedSentencesByTrack = Partial<Record<ProgressTrackKey, string[]>>;
type PracticeQuotaStatus = {
  dailyQuotaEnabled: boolean;
  quotaSeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
  exceeded: boolean;
  isVip: boolean;
  message: string | null;
};

export class ChapterProgressService {
  private getShanghaiDayKey(date: Date) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }

  private isVipActive(user: { vipPermanent: boolean; vipExpireAt: Date | null }) {
    return user.vipPermanent || (!!user.vipExpireAt && user.vipExpireAt > new Date());
  }

  private calcAddedPracticeSeconds(input: {
    existingTotalPracticeSeconds: number;
    totalPracticeSeconds?: number;
    durationSeconds?: number;
  }) {
    if (typeof input.totalPracticeSeconds === 'number') {
      return Math.max(0, input.totalPracticeSeconds - input.existingTotalPracticeSeconds);
    }
    if (typeof input.durationSeconds === 'number') {
      return Math.max(0, input.durationSeconds);
    }
    return 0;
  }

  private async assertAndConsumeDailyQuota(
    tx: Prisma.TransactionClient,
    userId: number,
    addedPracticeSeconds: number,
  ) {
    if (addedPracticeSeconds <= 0) return;

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { vipPermanent: true, vipExpireAt: true },
    });
    if (!user) throw new HttpError(401, '用户不存在或登录已失效');
    if (this.isVipActive(user)) return;

    const dayKey = this.getShanghaiDayKey(new Date());
    const usage = await tx.userDailyPracticeUsage.findUnique({
      where: { userId_dayKey: { userId, dayKey } },
      select: { practiceSeconds: true },
    });
    const usedSeconds = usage?.practiceSeconds ?? 0;
    const nextUsedSeconds = usedSeconds + addedPracticeSeconds;
    const quotaSeconds = Math.max(0, env.freeDailyQuotaSeconds);
    if (nextUsedSeconds > quotaSeconds) {
      const remainingSeconds = Math.max(0, quotaSeconds - usedSeconds);
      const quotaHint =
        remainingSeconds <= 0
          ? `尊贵会员每日练习时长上限为${Math.floor(quotaSeconds / 60)}分钟，今日已用尽。开通VIP可解锁不限时练习与全部功能。`
          : `尊贵会员每日练习时长上限为${Math.floor(quotaSeconds / 60)}分钟，今日剩余${remainingSeconds}秒。开通VIP可解锁不限时练习与全部功能。`;
      throw new HttpError(403, quotaHint);
    }

    await tx.userDailyPracticeUsage.upsert({
      where: { userId_dayKey: { userId, dayKey } },
      update: { practiceSeconds: { increment: addedPracticeSeconds } },
      create: { userId, dayKey, practiceSeconds: addedPracticeSeconds },
    });
  }

  async getDailyQuotaStatus(userId: number): Promise<PracticeQuotaStatus> {
    const quotaSeconds = Math.max(0, env.freeDailyQuotaSeconds);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { vipPermanent: true, vipExpireAt: true },
    });
    if (!user) throw new HttpError(401, '用户不存在或登录已失效');
    const isVip = this.isVipActive(user);
    if (isVip) {
      return {
        dailyQuotaEnabled: true,
        quotaSeconds,
        usedSeconds: 0,
        remainingSeconds: Number.MAX_SAFE_INTEGER,
        exceeded: false,
        isVip: true,
        message: null,
      };
    }

    const dayKey = this.getShanghaiDayKey(new Date());
    const usage = await prisma.userDailyPracticeUsage.findUnique({
      where: { userId_dayKey: { userId, dayKey } },
      select: { practiceSeconds: true },
    });
    const usedSeconds = usage?.practiceSeconds ?? 0;
    const remainingSeconds = Math.max(0, quotaSeconds - usedSeconds);
    const exceeded = quotaSeconds > 0 ? usedSeconds >= quotaSeconds : true;
    const message = exceeded
      ? `尊贵会员每日练习时长上限为${Math.floor(quotaSeconds / 60)}分钟，今日已用尽。开通VIP可解锁不限时练习与全部功能。`
      : null;
    return {
      dailyQuotaEnabled: true,
      quotaSeconds,
      usedSeconds,
      remainingSeconds,
      exceeded,
      isVip: false,
      message,
    };
  }

  private isMissingPuzzleColumnError(error: unknown) {
    const message = error instanceof Error ? error.message : String(error ?? '');
    return message.includes('puzzlePracticeItemIndex') && message.includes('does not exist');
  }

  private modeTrackKey(practiceMode: PracticeMode, segmented?: boolean): ProgressTrackKey {
    if (practiceMode === 'translate') return segmented ? 'translate_segmented' : 'translate';
    if (practiceMode === 'dictation') return segmented ? 'dictation_segmented' : 'dictation';
    if (practiceMode === 'puzzle') return 'puzzle';
    return 'listening';
  }

  private modeCheckpointField(practiceMode: PracticeMode, segmented?: boolean) {
    if (practiceMode === 'translate') {
      return segmented ? ('translateSegmentedPracticeItemIndex' as const) : ('translatePracticeItemIndex' as const);
    }
    if (practiceMode === 'dictation') {
      return segmented ? ('dictationSegmentedPracticeItemIndex' as const) : ('dictationPracticeItemIndex' as const);
    }
    if (practiceMode === 'puzzle') {
      return 'puzzlePracticeItemIndex' as const;
    }
    return 'listeningPracticeItemIndex' as const;
  }

  private normalizeCompletedSentencesByTrack(value: unknown): CompletedSentencesByTrack {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const source = value as Record<string, unknown>;
    return (['translate', 'translate_segmented', 'dictation', 'dictation_segmented', 'listening', 'puzzle'] as ProgressTrackKey[]).reduce(
      (result, key) => {
        const items = source[key];
        if (Array.isArray(items)) {
          result[key] = Array.from(new Set(items.filter((item): item is string => typeof item === 'string' && item.length > 0)));
        }
        return result;
      },
      {} as CompletedSentencesByTrack,
    );
  }

  private mergeCompletedSentences(
    current: unknown,
    dto: Pick<TouchChapterPracticeInput, 'practiceMode' | 'segmented' | 'completedSentencePublicId' | 'completedSentencePublicIds'>,
  ) {
    const next = this.normalizeCompletedSentencesByTrack(current);
    const trackKey = this.modeTrackKey(dto.practiceMode, dto.segmented);
    const merged = new Set(next[trackKey] || []);
    if (dto.completedSentencePublicId) merged.add(dto.completedSentencePublicId);
    for (const sentencePublicId of dto.completedSentencePublicIds || []) {
      merged.add(sentencePublicId);
    }
    next[trackKey] = Array.from(merged);
    return next;
  }

  private clearCompletedSentencesForTrack(current: unknown, practiceMode: PracticeMode, segmented?: boolean) {
    const next = this.normalizeCompletedSentencesByTrack(current);
    next[this.modeTrackKey(practiceMode, segmented)] = [];
    return next;
  }

  async findByUser(userId: number, query: ChapterProgressQuery) {
    const where = {
      userId,
      ...(query.courseId
        ? {
            chapter: {
              courseId: query.courseId,
              deletedAt: null,
              course: {
                deletedAt: null,
              },
            },
          }
        : {
            chapter: {
              deletedAt: null,
              course: {
                deletedAt: null,
              },
            },
          }),
    } as const;

    try {
      return await prisma.userChapterProgress.findMany({
        where,
        orderBy: [{ lastPracticedAt: 'desc' }, { chapterId: 'asc' }],
        select: {
          chapterId: true,
          completionCount: true,
          totalPracticeSeconds: true,
          currentSentenceIndex: true,
          currentPracticeItemIndex: true,
          translatePracticeItemIndex: true,
          translateSegmentedPracticeItemIndex: true,
          dictationPracticeItemIndex: true,
          dictationSegmentedPracticeItemIndex: true,
          listeningPracticeItemIndex: true,
          puzzlePracticeItemIndex: true,
          completedSentencesByTrack: true,
          lastPracticedAt: true,
        },
      });
    } catch (error) {
      if (!this.isMissingPuzzleColumnError(error)) throw error;
      const rows = await prisma.userChapterProgress.findMany({
        where,
        orderBy: [{ lastPracticedAt: 'desc' }, { chapterId: 'asc' }],
        select: {
          chapterId: true,
          completionCount: true,
          totalPracticeSeconds: true,
          currentSentenceIndex: true,
          currentPracticeItemIndex: true,
          translatePracticeItemIndex: true,
          translateSegmentedPracticeItemIndex: true,
          dictationPracticeItemIndex: true,
          dictationSegmentedPracticeItemIndex: true,
          listeningPracticeItemIndex: true,
          completedSentencesByTrack: true,
          lastPracticedAt: true,
        },
      });
      return rows.map((row) => ({ ...row, puzzlePracticeItemIndex: 0 }));
    }
  }

  async findByUserPublic(userId: number, query: { coursePublicId?: string }) {
    const where = {
      userId,
      ...(query.coursePublicId
        ? {
            chapter: {
              course: {
                publicId: query.coursePublicId,
                deletedAt: null,
              },
              deletedAt: null,
            },
          }
        : {
            chapter: {
              deletedAt: null,
              course: {
                deletedAt: null,
              },
            },
          }),
    } as const;

    let rows: Array<Record<string, unknown>>;

    try {
      rows = (await prisma.userChapterProgress.findMany({
        where,
        orderBy: [{ lastPracticedAt: 'desc' }, { chapterId: 'asc' }],
        select: {
          completionCount: true,
          totalPracticeSeconds: true,
          currentSentenceIndex: true,
          currentPracticeItemIndex: true,
          translatePracticeItemIndex: true,
          translateSegmentedPracticeItemIndex: true,
          dictationPracticeItemIndex: true,
          dictationSegmentedPracticeItemIndex: true,
          listeningPracticeItemIndex: true,
          puzzlePracticeItemIndex: true,
          completedSentencesByTrack: true,
          lastPracticedAt: true,
          chapter: {
            select: { publicId: true },
          },
        },
      })) as Array<Record<string, unknown>>;
    } catch (error) {
      if (!this.isMissingPuzzleColumnError(error)) throw error;
      const fallbackRows = await prisma.userChapterProgress.findMany({
        where,
        orderBy: [{ lastPracticedAt: 'desc' }, { chapterId: 'asc' }],
        select: {
          completionCount: true,
          totalPracticeSeconds: true,
          currentSentenceIndex: true,
          currentPracticeItemIndex: true,
          translatePracticeItemIndex: true,
          translateSegmentedPracticeItemIndex: true,
          dictationPracticeItemIndex: true,
          dictationSegmentedPracticeItemIndex: true,
          listeningPracticeItemIndex: true,
          completedSentencesByTrack: true,
          lastPracticedAt: true,
          chapter: {
            select: { publicId: true },
          },
        },
      }) as Array<Record<string, unknown>>;
      rows = fallbackRows.map((row) => ({ ...row, puzzlePracticeItemIndex: 0 }));
    }

    return rows
      .map((entry) => {
        const chapter = entry.chapter as { publicId?: string | null } | undefined;
        if (!chapter?.publicId) return null;
        const { chapter: _chapter, ...row } = entry;
        return {
          chapterPublicId: chapter.publicId,
          ...row,
        };
      })
      .filter(Boolean);
  }

  async completeByPublicId(userId: number, dto: CompleteChapterPracticeByPublicIdInput) {
    const chapterId = await this.resolveChapterId(dto.chapterPublicId);
    const { chapterPublicId: _chapterPublicId, ...rest } = dto;
    return this.complete(userId, { ...rest, chapterId });
  }

  async complete(userId: number, dto: CompleteChapterPracticeInput) {
    const chapter = await prisma.chapter.findFirst({
      where: {
        id: dto.chapterId,
        deletedAt: null,
        course: { deletedAt: null },
      },
      select: { id: true, courseId: true },
    });

    if (!chapter) throw new HttpError(404, '章节不存在');

    const now = new Date();
    const checkpointField = this.modeCheckpointField(dto.practiceMode, dto.segmented);
    const existingProgress = await prisma.userChapterProgress.findUnique({
      where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
      select: { completedSentencesByTrack: true, totalPracticeSeconds: true },
    });
    const addedPracticeSeconds = this.calcAddedPracticeSeconds({
      existingTotalPracticeSeconds: existingProgress?.totalPracticeSeconds ?? 0,
      totalPracticeSeconds: dto.totalPracticeSeconds,
      durationSeconds: dto.durationSeconds,
    });
    const completedSentencesByTrack = this.mergeCompletedSentences(existingProgress?.completedSentencesByTrack, dto);
    const totalPracticeSeconds =
      dto.totalPracticeSeconds ?? (existingProgress?.totalPracticeSeconds ?? 0) + (dto.durationSeconds ?? 0);
    await prisma.$transaction(async (tx) => {
      await this.assertAndConsumeDailyQuota(tx, userId, addedPracticeSeconds);
      await tx.userLearnedCourse.upsert({
        where: { userId_courseId: { userId, courseId: chapter.courseId } },
        update: { lastLearnedAt: now },
        create: { userId, courseId: chapter.courseId, lastLearnedAt: now },
      });
      await tx.userChapterProgress.upsert({
        where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
        update: {
          completionCount: { increment: 1 },
          totalPracticeSeconds,
          currentSentenceIndex: 0,
          currentPracticeItemIndex: 0,
          [checkpointField]: 0,
          completedSentencesByTrack,
          lastPracticedAt: now,
        },
        create: {
          userId,
          chapterId: dto.chapterId,
          completionCount: 1,
          totalPracticeSeconds,
          currentSentenceIndex: 0,
          currentPracticeItemIndex: 0,
          translatePracticeItemIndex: 0,
          translateSegmentedPracticeItemIndex: 0,
          dictationPracticeItemIndex: 0,
          dictationSegmentedPracticeItemIndex: 0,
          listeningPracticeItemIndex: 0,
          puzzlePracticeItemIndex: 0,
          completedSentencesByTrack,
          lastPracticedAt: now,
        },
      });
    });

    return { success: true };
  }

  async touch(userId: number, dto: TouchChapterPracticeInput) {
    const chapter = await prisma.chapter.findFirst({
      where: {
        id: dto.chapterId,
        deletedAt: null,
        course: { deletedAt: null },
      },
      select: { id: true, courseId: true },
    });

    if (!chapter) throw new HttpError(404, '章节不存在');

    const now = new Date();
    const checkpointField = this.modeCheckpointField(dto.practiceMode, dto.segmented);
    const existingProgress = await prisma.userChapterProgress.findUnique({
      where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
      select: { completedSentencesByTrack: true, totalPracticeSeconds: true },
    });
    const addedPracticeSeconds = this.calcAddedPracticeSeconds({
      existingTotalPracticeSeconds: existingProgress?.totalPracticeSeconds ?? 0,
      totalPracticeSeconds: dto.totalPracticeSeconds,
      durationSeconds: dto.durationSeconds,
    });
    const completedSentencesByTrack = this.mergeCompletedSentences(existingProgress?.completedSentencesByTrack, dto);
    const totalPracticeSeconds =
      dto.totalPracticeSeconds ?? (existingProgress?.totalPracticeSeconds ?? 0) + (dto.durationSeconds ?? 0);
    await prisma.$transaction(async (tx) => {
      await this.assertAndConsumeDailyQuota(tx, userId, addedPracticeSeconds);
      await tx.userLearnedCourse.upsert({
        where: { userId_courseId: { userId, courseId: chapter.courseId } },
        update: { lastLearnedAt: now },
        create: { userId, courseId: chapter.courseId, lastLearnedAt: now },
      });
      await tx.userChapterProgress.upsert({
        where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
        update: {
          totalPracticeSeconds,
          currentSentenceIndex: dto.currentSentenceIndex ?? 0,
          currentPracticeItemIndex: dto.currentPracticeItemIndex ?? 0,
          [checkpointField]: dto.currentPracticeItemIndex ?? 0,
          completedSentencesByTrack,
          lastPracticedAt: now,
        },
        create: {
          userId,
          chapterId: dto.chapterId,
          completionCount: 0,
          totalPracticeSeconds,
          currentSentenceIndex: dto.currentSentenceIndex ?? 0,
          currentPracticeItemIndex: dto.currentPracticeItemIndex ?? 0,
          translatePracticeItemIndex: dto.practiceMode === 'translate' && !dto.segmented ? (dto.currentPracticeItemIndex ?? 0) : 0,
          translateSegmentedPracticeItemIndex:
            dto.practiceMode === 'translate' && dto.segmented ? (dto.currentPracticeItemIndex ?? 0) : 0,
          dictationPracticeItemIndex: dto.practiceMode === 'dictation' && !dto.segmented ? (dto.currentPracticeItemIndex ?? 0) : 0,
          dictationSegmentedPracticeItemIndex:
            dto.practiceMode === 'dictation' && dto.segmented ? (dto.currentPracticeItemIndex ?? 0) : 0,
          listeningPracticeItemIndex: dto.practiceMode === 'listening' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          puzzlePracticeItemIndex: dto.practiceMode === 'puzzle' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          completedSentencesByTrack,
          lastPracticedAt: now,
        },
      });
    });

    return { success: true };
  }

  async touchByPublicId(userId: number, dto: TouchChapterPracticeByPublicIdInput) {
    const chapterId = await this.resolveChapterId(dto.chapterPublicId);
    const { chapterPublicId: _chapterPublicId, ...rest } = dto;
    return this.touch(userId, { ...rest, chapterId });
  }

  async reset(userId: number, dto: ResetChapterPracticeInput) {
    const chapter = await prisma.chapter.findFirst({
      where: {
        id: dto.chapterId,
        deletedAt: null,
        course: { deletedAt: null },
      },
      select: { id: true },
    });

    if (!chapter) throw new HttpError(404, '章节不存在');

    const checkpointField = this.modeCheckpointField(dto.practiceMode, dto.segmented);
    const existingProgress = await prisma.userChapterProgress.findUnique({
      where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
      select: { completedSentencesByTrack: true },
    });
    const completedSentencesByTrack = this.clearCompletedSentencesForTrack(
      existingProgress?.completedSentencesByTrack,
      dto.practiceMode,
      dto.segmented,
    );
    await prisma.userChapterProgress.upsert({
      where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
      update: {
        totalPracticeSeconds: 0,
        currentSentenceIndex: 0,
        currentPracticeItemIndex: 0,
        [checkpointField]: 0,
        completedSentencesByTrack,
      },
      create: {
        userId,
        chapterId: dto.chapterId,
        completionCount: 0,
        totalPracticeSeconds: 0,
        currentSentenceIndex: 0,
        currentPracticeItemIndex: 0,
        translatePracticeItemIndex: 0,
        translateSegmentedPracticeItemIndex: 0,
        dictationPracticeItemIndex: 0,
        dictationSegmentedPracticeItemIndex: 0,
        listeningPracticeItemIndex: 0,
        puzzlePracticeItemIndex: 0,
        completedSentencesByTrack,
      },
    });

    return { success: true };
  }

  async resetByPublicId(userId: number, dto: ResetChapterPracticeByPublicIdInput) {
    const chapterId = await this.resolveChapterId(dto.chapterPublicId);
    const { chapterPublicId: _chapterPublicId, ...rest } = dto;
    return this.reset(userId, { ...rest, chapterId });
  }

  private async resolveChapterId(chapterPublicId: string) {
    const chapter = await prisma.chapter.findFirst({
      where: {
        publicId: chapterPublicId,
        deletedAt: null,
        course: { deletedAt: null },
      },
      select: { id: true },
    });
    if (!chapter) throw new HttpError(404, '章节不存在');
    return chapter.id;
  }
}
