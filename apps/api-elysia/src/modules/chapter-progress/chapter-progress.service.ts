import {
  type ChapterProgressQuery,
  type CompleteChapterPracticeInput,
  type PracticeDifficulty,
  type PracticeMode,
  type ResetChapterPracticeInput,
  type TouchChapterPracticeInput,
} from '@english/schemas';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export class ChapterProgressService {
  private modeDifficultyCheckpointField(practiceMode: PracticeMode, difficulty: PracticeDifficulty) {
    if (practiceMode === 'translate') {
      if (difficulty === 'beginner') return 'translateBeginnerPracticeItemIndex' as const;
      if (difficulty === 'intermediate') return 'translateIntermediatePracticeItemIndex' as const;
      return 'translateAdvancedPracticeItemIndex' as const;
    }
    if (practiceMode === 'dictation') {
      if (difficulty === 'beginner') return 'dictationBeginnerPracticeItemIndex' as const;
      if (difficulty === 'intermediate') return 'dictationIntermediatePracticeItemIndex' as const;
      return 'dictationAdvancedPracticeItemIndex' as const;
    }
    if (difficulty === 'beginner') return 'listeningBeginnerPracticeItemIndex' as const;
    if (difficulty === 'intermediate') return 'listeningIntermediatePracticeItemIndex' as const;
    return 'listeningAdvancedPracticeItemIndex' as const;
  }

  private modeCheckpointFields(practiceMode: PracticeMode) {
    if (practiceMode === 'translate') {
      return [
        'translateBeginnerPracticeItemIndex',
        'translateIntermediatePracticeItemIndex',
        'translateAdvancedPracticeItemIndex',
      ] as const;
    }
    if (practiceMode === 'dictation') {
      return [
        'dictationBeginnerPracticeItemIndex',
        'dictationIntermediatePracticeItemIndex',
        'dictationAdvancedPracticeItemIndex',
      ] as const;
    }
    return [
      'listeningBeginnerPracticeItemIndex',
      'listeningIntermediatePracticeItemIndex',
      'listeningAdvancedPracticeItemIndex',
    ] as const;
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
        beginnerPracticeItemIndex: true,
        intermediatePracticeItemIndex: true,
        advancedPracticeItemIndex: true,
        translateBeginnerPracticeItemIndex: true,
        translateIntermediatePracticeItemIndex: true,
        translateAdvancedPracticeItemIndex: true,
        dictationBeginnerPracticeItemIndex: true,
        dictationIntermediatePracticeItemIndex: true,
        dictationAdvancedPracticeItemIndex: true,
        listeningBeginnerPracticeItemIndex: true,
        listeningIntermediatePracticeItemIndex: true,
        listeningAdvancedPracticeItemIndex: true,
        lastPracticedAt: true,
      },
    });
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
    const checkpointField = this.modeDifficultyCheckpointField(dto.practiceMode, dto.difficulty);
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
          beginnerPracticeItemIndex: 0,
          intermediatePracticeItemIndex: 0,
          advancedPracticeItemIndex: 0,
          translateBeginnerPracticeItemIndex: 0,
          translateIntermediatePracticeItemIndex: 0,
          translateAdvancedPracticeItemIndex: 0,
          dictationBeginnerPracticeItemIndex: 0,
          dictationIntermediatePracticeItemIndex: 0,
          dictationAdvancedPracticeItemIndex: 0,
          listeningBeginnerPracticeItemIndex: 0,
          listeningIntermediatePracticeItemIndex: 0,
          listeningAdvancedPracticeItemIndex: 0,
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
    const checkpointField = this.modeDifficultyCheckpointField(dto.practiceMode, dto.difficulty);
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
          beginnerPracticeItemIndex: 0,
          intermediatePracticeItemIndex: 0,
          advancedPracticeItemIndex: 0,
          translateBeginnerPracticeItemIndex: dto.practiceMode === 'translate' && dto.difficulty === 'beginner' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          translateIntermediatePracticeItemIndex:
            dto.practiceMode === 'translate' && dto.difficulty === 'intermediate' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          translateAdvancedPracticeItemIndex: dto.practiceMode === 'translate' && dto.difficulty === 'advanced' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          dictationBeginnerPracticeItemIndex: dto.practiceMode === 'dictation' && dto.difficulty === 'beginner' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          dictationIntermediatePracticeItemIndex:
            dto.practiceMode === 'dictation' && dto.difficulty === 'intermediate' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          dictationAdvancedPracticeItemIndex: dto.practiceMode === 'dictation' && dto.difficulty === 'advanced' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          listeningBeginnerPracticeItemIndex: dto.practiceMode === 'listening' && dto.difficulty === 'beginner' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          listeningIntermediatePracticeItemIndex:
            dto.practiceMode === 'listening' && dto.difficulty === 'intermediate' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          listeningAdvancedPracticeItemIndex: dto.practiceMode === 'listening' && dto.difficulty === 'advanced' ? (dto.currentPracticeItemIndex ?? 0) : 0,
          lastPracticedAt: now,
        },
      }),
    ]);

    return { success: true };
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

    const [beginnerField, intermediateField, advancedField] = this.modeCheckpointFields(dto.practiceMode);
    await prisma.userChapterProgress.upsert({
      where: { userId_chapterId: { userId, chapterId: dto.chapterId } },
      update: {
        currentSentenceIndex: 0,
        currentPracticeItemIndex: 0,
        [beginnerField]: 0,
        [intermediateField]: 0,
        [advancedField]: 0,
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
        translateBeginnerPracticeItemIndex: 0,
        translateIntermediatePracticeItemIndex: 0,
        translateAdvancedPracticeItemIndex: 0,
        dictationBeginnerPracticeItemIndex: 0,
        dictationIntermediatePracticeItemIndex: 0,
        dictationAdvancedPracticeItemIndex: 0,
        listeningBeginnerPracticeItemIndex: 0,
        listeningIntermediatePracticeItemIndex: 0,
        listeningAdvancedPracticeItemIndex: 0,
      },
    });

    return { success: true };
  }
}
