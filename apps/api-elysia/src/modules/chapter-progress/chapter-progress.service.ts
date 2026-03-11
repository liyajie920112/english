import {
  type ChapterProgressQuery,
  type CompleteChapterPracticeInput,
  type PracticeDifficulty,
  type ResetChapterPracticeInput,
  type TouchChapterPracticeInput,
} from '@english/schemas';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export class ChapterProgressService {
  private difficultyCheckpointField(difficulty: PracticeDifficulty) {
    if (difficulty === 'beginner') return 'beginnerPracticeItemIndex' as const;
    if (difficulty === 'intermediate') return 'intermediatePracticeItemIndex' as const;
    return 'advancedPracticeItemIndex' as const;
  }

  async findByUser(userId: number, query: ChapterProgressQuery) {
    return prisma.userChapterProgress.findMany({
      where: {
        userId,
        ...(query.courseId
          ? {
              chapter: {
                courseId: query.courseId,
              },
            }
          : {}),
      },
      orderBy: [{ lastPracticedAt: 'desc' }, { chapterId: 'asc' }],
      select: {
        chapterId: true,
        completionCount: true,
        totalPracticeSeconds: true,
        currentSentenceIndex: true,
        currentPracticeItemIndex: true,
        beginnerPracticeItemIndex: true,
        intermediatePracticeItemIndex: true,
        advancedPracticeItemIndex: true,
        lastPracticedAt: true,
      },
    });
  }

  async complete(userId: number, dto: CompleteChapterPracticeInput) {
    const chapter = await prisma.chapter.findUnique({
      where: { id: dto.chapterId },
      select: { id: true, courseId: true },
    });

    if (!chapter) throw new HttpError(404, '章节不存在');

    const now = new Date();
    const checkpointField = this.difficultyCheckpointField(dto.difficulty);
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
          beginnerPracticeItemIndex: dto.difficulty === 'beginner' ? 0 : 0,
          intermediatePracticeItemIndex: dto.difficulty === 'intermediate' ? 0 : 0,
          advancedPracticeItemIndex: dto.difficulty === 'advanced' ? 0 : 0,
          lastPracticedAt: now,
        },
      }),
    ]);

    return { success: true };
  }

  async touch(userId: number, dto: TouchChapterPracticeInput) {
    const chapter = await prisma.chapter.findUnique({
      where: { id: dto.chapterId },
      select: { id: true, courseId: true },
    });

    if (!chapter) throw new HttpError(404, '章节不存在');

    const now = new Date();
    const checkpointField = this.difficultyCheckpointField(dto.difficulty);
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
          beginnerPracticeItemIndex: dto.difficulty === 'beginner' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          intermediatePracticeItemIndex: dto.difficulty === 'intermediate' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          advancedPracticeItemIndex: dto.difficulty === 'advanced' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          lastPracticedAt: now,
        },
      }),
    ]);

    return { success: true };
  }

  async reset(userId: number, dto: ResetChapterPracticeInput) {
    const chapter = await prisma.chapter.findUnique({
      where: { id: dto.chapterId },
      select: { id: true },
    });

    if (!chapter) throw new HttpError(404, '章节不存在');

    await prisma.userChapterProgress.upsert({
      where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
      update: {
        currentSentenceIndex: 0,
        currentPracticeItemIndex: 0,
        beginnerPracticeItemIndex: 0,
        intermediatePracticeItemIndex: 0,
        advancedPracticeItemIndex: 0,
      },
      create: {
        userId,
        chapterId: dto.chapterId,
        completionCount: 0,
        totalPracticeSeconds: 0,
        currentSentenceIndex: 0,
        currentPracticeItemIndex: 0,
        beginnerPracticeItemIndex: 0,
        intermediatePracticeItemIndex: 0,
        advancedPracticeItemIndex: 0,
      },
    });

    return { success: true };
  }
}
