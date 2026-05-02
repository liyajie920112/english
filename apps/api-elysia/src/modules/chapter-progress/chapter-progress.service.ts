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
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

type ProgressTrackKey = 'translate' | 'translate_segmented' | 'dictation' | 'dictation_segmented' | 'listening';
type CompletedSentencesByTrack = Partial<Record<ProgressTrackKey, string[]>>;

export class ChapterProgressService {
  private modeTrackKey(practiceMode: PracticeMode, segmented?: boolean): ProgressTrackKey {
    if (practiceMode === 'translate') return segmented ? 'translate_segmented' : 'translate';
    if (practiceMode === 'dictation') return segmented ? 'dictation_segmented' : 'dictation';
    return 'listening';
  }

  private modeCheckpointField(practiceMode: PracticeMode, segmented?: boolean) {
    if (practiceMode === 'translate') {
      return segmented ? ('translateSegmentedPracticeItemIndex' as const) : ('translatePracticeItemIndex' as const);
    }
    if (practiceMode === 'dictation') {
      return segmented ? ('dictationSegmentedPracticeItemIndex' as const) : ('dictationPracticeItemIndex' as const);
    }
    return 'listeningPracticeItemIndex' as const;
  }

  private normalizeCompletedSentencesByTrack(value: unknown): CompletedSentencesByTrack {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const source = value as Record<string, unknown>;
    return (['translate', 'translate_segmented', 'dictation', 'dictation_segmented', 'listening'] as ProgressTrackKey[]).reduce(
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
    return prisma.userChapterProgress.findMany({
      where: {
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
      },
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
  }

  async findByUserPublic(userId: number, query: { coursePublicId?: string }) {
    const rows = await prisma.userChapterProgress.findMany({
      where: {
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
      },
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
    });

    return rows.map(({ chapter, ...row }) => ({
      chapterPublicId: chapter.publicId,
      ...row,
    }));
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
    const completedSentencesByTrack = this.mergeCompletedSentences(existingProgress?.completedSentencesByTrack, dto);
    const totalPracticeSeconds =
      dto.totalPracticeSeconds ?? (existingProgress?.totalPracticeSeconds ?? 0) + (dto.durationSeconds ?? 0);
    await prisma.$transaction([
      prisma.userLearnedCourse.upsert({
        where: { userId_courseId: { userId, courseId: chapter.courseId } },
        update: { lastLearnedAt: now },
        create: { userId, courseId: chapter.courseId, lastLearnedAt: now },
      }),
      prisma.userChapterProgress.upsert({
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
          completedSentencesByTrack,
          lastPracticedAt: now,
        },
      }),
    ]);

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
    const completedSentencesByTrack = this.mergeCompletedSentences(existingProgress?.completedSentencesByTrack, dto);
    const totalPracticeSeconds =
      dto.totalPracticeSeconds ?? (existingProgress?.totalPracticeSeconds ?? 0) + (dto.durationSeconds ?? 0);
    await prisma.$transaction([
      prisma.userLearnedCourse.upsert({
        where: { userId_courseId: { userId, courseId: chapter.courseId } },
        update: { lastLearnedAt: now },
        create: { userId, courseId: chapter.courseId, lastLearnedAt: now },
      }),
      prisma.userChapterProgress.upsert({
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
          completedSentencesByTrack,
          lastPracticedAt: now,
        },
      }),
    ]);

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
