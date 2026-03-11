import {
  type ChapterProgressQuery,
  type CompleteChapterPracticeInput,
  type TouchChapterPracticeInput,
} from '@english/schemas';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export class ChapterProgressService {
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
          lastPracticedAt: now,
        },
        create: {
          userId,
          chapterId: dto.chapterId,
          completionCount: 1,
          totalPracticeSeconds: dto.durationSeconds ?? 0,
          currentSentenceIndex: 0,
          currentPracticeItemIndex: 0,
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
          lastPracticedAt: now,
        },
        create: {
          userId,
          chapterId: dto.chapterId,
          completionCount: 0,
          totalPracticeSeconds: dto.durationSeconds ?? 0,
          currentSentenceIndex: dto.currentSentenceIndex ?? 0,
          currentPracticeItemIndex: dto.currentPracticeItemIndex ?? 0,
          lastPracticedAt: now,
        },
      }),
    ]);

    return { success: true };
  }
}
