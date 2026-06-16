import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { StorageService } from '../storage/storage.service';
import { CHAPTER_SECURE_PUBLISH_STATUS } from '../../constants/chapter-secure-status';
import { COURSE_PUBLISH_STATUS } from '@english/schemas';

export class LearnedCoursesService {
  private readonly storageService = new StorageService();
  private readonly shanghaiDayFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  private toShanghaiDayKey(date: Date) {
    return this.shanghaiDayFormatter.format(date);
  }

  private shiftDayKey(dayKey: string, offset: number) {
    const base = new Date(`${dayKey}T00:00:00+08:00`);
    base.setDate(base.getDate() + offset);
    return this.toShanghaiDayKey(base);
  }

  private computeRangeKeys(range: 'today' | 'week' | 'month', todayKey: string) {
    if (range === 'today') return { startKey: todayKey, endKey: todayKey };
    if (range === 'week') return { startKey: this.shiftDayKey(todayKey, -6), endKey: todayKey };
    return {
      startKey: `${todayKey.slice(0, 8)}01`,
      endKey: todayKey,
    };
  }

  async getLearningStats(userId: number) {
    const todayKey = this.toShanghaiDayKey(new Date());
    const weekRange = this.computeRangeKeys('week', todayKey);
    const monthRange = this.computeRangeKeys('month', todayKey);

    const [dailyUsageRows, chapterProgressRows] = await Promise.all([
      prisma.userDailyPracticeUsage.findMany({
        where: {
          userId,
          dayKey: {
            gte: monthRange.startKey,
            lte: monthRange.endKey,
          },
        },
        select: {
          dayKey: true,
          practiceSeconds: true,
        },
        orderBy: { dayKey: 'asc' },
      }),
      prisma.userChapterProgress.findMany({
        where: { userId },
        select: {
          chapterId: true,
          lastPracticedAt: true,
        },
      }),
    ]);

    const sumSeconds = (startKey: string, endKey: string) =>
      dailyUsageRows
        .filter((row) => row.dayKey >= startKey && row.dayKey <= endKey)
        .reduce((sum, row) => sum + row.practiceSeconds, 0);

    const activeDays = (startKey: string, endKey: string) =>
      dailyUsageRows.filter((row) => row.dayKey >= startKey && row.dayKey <= endKey && row.practiceSeconds > 0).length;

    const practicedChapterCount = (range: { start: Date; end: Date }) =>
      new Set(
        chapterProgressRows
          .filter((row) => row.lastPracticedAt && row.lastPracticedAt >= range.start && row.lastPracticedAt <= range.end)
          .map((row) => row.chapterId),
      ).size;

    let streakDays = 0;
    for (let offset = 0; ; offset += 1) {
      const key = this.shiftDayKey(todayKey, -offset);
      const used = dailyUsageRows.find((row) => row.dayKey === key)?.practiceSeconds ?? 0;
      if (used <= 0) break;
      streakDays += 1;
    }

    const now = new Date();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(dayStart);
    weekStart.setDate(weekStart.getDate() - 6);
    const monthStart = new Date(dayStart.getFullYear(), dayStart.getMonth(), 1);

    return {
      today: {
        practiceSeconds: sumSeconds(todayKey, todayKey),
        activeDays: activeDays(todayKey, todayKey),
        practicedChapterCount: practicedChapterCount({ start: dayStart, end: now }),
        streakDays,
      },
      week: {
        practiceSeconds: sumSeconds(weekRange.startKey, weekRange.endKey),
        activeDays: activeDays(weekRange.startKey, weekRange.endKey),
        practicedChapterCount: practicedChapterCount({ start: weekStart, end: now }),
        streakDays,
      },
      month: {
        practiceSeconds: sumSeconds(monthRange.startKey, monthRange.endKey),
        activeDays: activeDays(monthRange.startKey, monthRange.endKey),
        practicedChapterCount: practicedChapterCount({ start: monthStart, end: now }),
        streakDays,
      },
    };
  }

  async findOverviewByUser(userId: number, query?: { page?: number; pageSize?: number }) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    const page = query?.page ?? 1;
    const pageSize = query?.pageSize ?? 20;

    const where = {
      deletedAt: null,
      publishStatus: COURSE_PUBLISH_STATUS.PUBLISHED,
      learnedByUsers: {
        some: { userId },
      },
    } as const;

    const [total, courses] = await prisma.$transaction([
      prisma.course.count({ where }),
      prisma.course.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { id: 'asc' },
        select: {
          id: true,
          publicId: true,
          title: true,
          description: true,
          coverKey: true,
          category: { select: { publicId: true } },
          chapters: {
            where: { deletedAt: null },
            orderBy: [{ order: 'asc' }, { id: 'asc' }],
            select: {
              id: true,
              publicId: true,
              title: true,
              order: true,
              securePublishStatus: true,
              _count: { select: { sentences: { where: { deletedAt: null } } } },
              userProgresses: {
                where: { userId },
                select: {
                  chapterId: true,
                  completionCount: true,
                  totalPracticeSeconds: true,
                  currentSentenceIndex: true,
                  lastPracticedAt: true,
                },
              },
            },
          },
        },
      }),
    ]);

    const items = await Promise.all(
      courses.map(async (course) => {
        const chapters = course.chapters.map(({ _count, userProgresses, ...chapter }) => ({
          ...chapter,
          sentenceCount: _count?.sentences ?? 0,
          userProgress: userProgresses[0] ?? null,
        }));
        const chapterCount = chapters.length;
        const completedChapterCount = chapters.filter((chapter) => (chapter.userProgress?.completionCount || 0) > 0).length;
        const progressPercent = chapterCount > 0 ? Math.max(0, Math.round((completedChapterCount / chapterCount) * 100)) : 0;
        const totalPracticeSeconds = chapters.reduce(
          (sum, chapter) => sum + (chapter.userProgress?.totalPracticeSeconds || 0),
          0,
        );
        const todayPracticeSeconds = chapters.reduce((sum, chapter) => {
          const lastPracticedAt = chapter.userProgress?.lastPracticedAt;
          if (!lastPracticedAt) return sum;
          const practicedAt = new Date(lastPracticedAt);
          if (practicedAt >= todayStart && practicedAt < tomorrowStart) {
            return sum + (chapter.userProgress?.totalPracticeSeconds || 0);
          }
          return sum;
        }, 0);
        const lastPracticedAt =
          [...chapters]
            .map((chapter) => chapter.userProgress?.lastPracticedAt)
            .filter(Boolean)
            .sort((a, b) => new Date(b || '').getTime() - new Date(a || '').getTime())[0] || null;
        const continueChapter =
          chapters.find((chapter) => (chapter.userProgress?.completionCount || 0) === 0) || chapters[0] || null;
        const continueChapterSummary = continueChapter
          ? {
              publicId: continueChapter.publicId,
              title: continueChapter.title,
              sentenceCount: continueChapter.sentenceCount,
              practicedSentenceCount: Math.min(
                continueChapter.sentenceCount,
                continueChapter.userProgress?.currentSentenceIndex || 0,
              ),
            }
          : null;
        const normalizedCourse = {
          publicId: course.publicId,
          title: course.title,
          description: course.description,
          categoryPublicId: course.category?.publicId ?? null,
          chapterCount,
          completedChapterCount,
          progressPercent,
          totalPracticeSeconds,
          todayPracticeSeconds,
          practicedToday: todayPracticeSeconds > 0,
          lastPracticedAt,
          continueChapter: continueChapterSummary,
        };
        if (!course.coverKey) {
          return {
            ...normalizedCourse,
            coverUrl: null,
          };
        }
        return {
          ...normalizedCourse,
          coverUrl: this.storageService.getPublicObjectUrl(course.coverKey),
        };
      }),
    );
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async findByUser(userId: number) {
    const courses = await prisma.course.findMany({
      where: {
        deletedAt: null,
        publishStatus: COURSE_PUBLISH_STATUS.PUBLISHED,
        learnedByUsers: {
          some: { userId },
        },
      },
      orderBy: { id: 'asc' },
      include: {
        category: true,
          chapters: {
          where: { deletedAt: null },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            _count: { select: { sentences: { where: { deletedAt: null } } } },
            userProgresses: {
              where: { userId },
              select: {
                chapterId: true,
                completionCount: true,
                totalPracticeSeconds: true,
                currentSentenceIndex: true,
                lastPracticedAt: true,
              },
            },
          },
        },
      },
    });

    return Promise.all(
      courses.map(async (course) => {
        const normalizedCourse = {
          publicId: course.publicId,
          title: course.title,
          description: course.description,
          coverKey: course.coverKey,
          coverUrl: null,
          categoryPublicId: course.category?.publicId ?? null,
          chapters: course.chapters.map(({ _count, ...chapter }) => ({
            publicId: chapter.publicId,
            title: chapter.title,
            description: chapter.description,
            order: chapter.order,
            securePublishStatus: chapter.securePublishStatus ?? CHAPTER_SECURE_PUBLISH_STATUS.UNPUBLISHED,
            sentenceCount: _count?.sentences ?? 0,
            userProgress: chapter.userProgresses[0]
              ? {
                  chapterPublicId: chapter.publicId,
                  completionCount: chapter.userProgresses[0].completionCount,
                  totalPracticeSeconds: chapter.userProgresses[0].totalPracticeSeconds,
                  currentSentenceIndex: chapter.userProgresses[0].currentSentenceIndex,
                  lastPracticedAt: chapter.userProgresses[0].lastPracticedAt,
                }
              : null,
          })),
        };
        if (!normalizedCourse.coverKey) {
          return {
            ...normalizedCourse,
            coverUrl: null,
          };
        }
        return {
          ...normalizedCourse,
          coverUrl: this.storageService.getPublicObjectUrl(normalizedCourse.coverKey),
        };
      }),
    );
  }

  async add(userId: number, courseId: number) {
    const [user, course] = await Promise.all([
      prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: { id: true } }),
      prisma.course.findFirst({ where: { id: courseId, deletedAt: null }, select: { id: true } }),
    ]);

    if (!user) throw new HttpError(404, '用户不存在');
    if (!course) throw new HttpError(404, '课程不存在');

    await prisma.userLearnedCourse.upsert({
      where: { userId_courseId: { userId, courseId } },
      update: { lastLearnedAt: new Date() },
      create: { userId, courseId, lastLearnedAt: new Date() },
    });

    return { success: true };
  }

  async addByPublicId(userId: number, coursePublicId: string) {
    const course = await prisma.course.findFirst({
      where: { publicId: coursePublicId, deletedAt: null },
      select: { id: true },
    });
    if (!course) throw new HttpError(404, '课程不存在');
    return this.add(userId, course.id);
  }

  async remove(userId: number, courseId: number) {
    const existing = await prisma.userLearnedCourse.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { userId: true },
    });

    if (!existing) throw new HttpError(404, '课程不在我的课程中');

    await prisma.userLearnedCourse.delete({
      where: { userId_courseId: { userId, courseId } },
    });

    return { success: true };
  }

  async removeByPublicId(userId: number, coursePublicId: string) {
    const course = await prisma.course.findFirst({
      where: { publicId: coursePublicId, deletedAt: null },
      select: { id: true },
    });
    if (!course) throw new HttpError(404, '课程不存在');
    return this.remove(userId, course.id);
  }
}
