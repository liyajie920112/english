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

export class ChapterProgressService {
  private modeCheckpointField(practiceMode: PracticeMode, segmented?: boolean) {
    if (practiceMode === 'translate') {
      return segmented ? ('translateSegmentedPracticeItemIndex' as const) : ('translatePracticeItemIndex' as const);
    }
    if (practiceMode === 'dictation') {
      return segmented ? ('dictationSegmentedPracticeItemIndex' as const) : ('dictationPracticeItemIndex' as const);
    }
    return 'listeningPracticeItemIndex' as const;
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
          totalPracticeSeconds: { increment: dto.durationSeconds ?? 0 },
          currentSentenceIndex: 0,
          currentPracticeItemIndex: 0,
          [checkpointField]: 0,
          lastPracticedAt: now,
        },
        create: {
          userId,
          chapterId: dto.chapterId,
          completionCount: 1,
          totalPracticeSeconds: dto.durationSeconds ?? 0,
          currentSentenceIndex: 0,
          currentPracticeItemIndex: 0,
          translatePracticeItemIndex: 0,
          translateSegmentedPracticeItemIndex: 0,
          dictationPracticeItemIndex: 0,
          dictationSegmentedPracticeItemIndex: 0,
          listeningPracticeItemIndex: 0,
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
    await prisma.$transaction([
      prisma.userLearnedCourse.upsert({
        where: { userId_courseId: { userId, courseId: chapter.courseId } },
        update: { lastLearnedAt: now },
        create: { userId, courseId: chapter.courseId, lastLearnedAt: now },
      }),
      prisma.userChapterProgress.upsert({
        where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
        update: {
          totalPracticeSeconds: { increment: dto.durationSeconds ?? 0 },
          currentSentenceIndex: dto.currentSentenceIndex ?? 0,
          currentPracticeItemIndex: dto.currentPracticeItemIndex ?? 0,
          [checkpointField]: dto.currentPracticeItemIndex ?? 0,
          lastPracticedAt: now,
        },
        create: {
          userId,
          chapterId: dto.chapterId,
          completionCount: 0,
          totalPracticeSeconds: dto.durationSeconds ?? 0,
          currentSentenceIndex: dto.currentSentenceIndex ?? 0,
          currentPracticeItemIndex: dto.currentPracticeItemIndex ?? 0,
          translatePracticeItemIndex: dto.practiceMode === 'translate' && !dto.segmented ? (dto.currentPracticeItemIndex ?? 0) : 0,
          translateSegmentedPracticeItemIndex:
            dto.practiceMode === 'translate' && dto.segmented ? (dto.currentPracticeItemIndex ?? 0) : 0,
          dictationPracticeItemIndex: dto.practiceMode === 'dictation' && !dto.segmented ? (dto.currentPracticeItemIndex ?? 0) : 0,
          dictationSegmentedPracticeItemIndex:
            dto.practiceMode === 'dictation' && dto.segmented ? (dto.currentPracticeItemIndex ?? 0) : 0,
          listeningPracticeItemIndex: dto.practiceMode === 'listening' ? (dto.currentPracticeItemIndex ?? 0) : 0,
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
    await prisma.userChapterProgress.upsert({
      where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
      update: {
        currentSentenceIndex: 0,
        currentPracticeItemIndex: 0,
        [checkpointField]: 0,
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
