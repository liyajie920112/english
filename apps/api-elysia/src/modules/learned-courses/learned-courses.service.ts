import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { StorageService } from '../storage/storage.service';

export class LearnedCoursesService {
  private readonly storageService = new StorageService();

  async findByUser(userId: number) {
    const courses = await prisma.course.findMany({
      where: {
        deletedAt: null,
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
            _count: { select: { sentences: true } },
            userProgresses: {
              where: { userId },
              select: {
                chapterId: true,
                completionCount: true,
                totalPracticeSeconds: true,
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
          ...course,
          chapters: course.chapters.map((chapter) => ({
            ...chapter,
            userProgress: chapter.userProgresses[0] ?? null,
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
          coverUrl: await this.storageService.getSignedObjectUrl(normalizedCourse.coverKey),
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

  async remove(userId: number, courseId: number) {
    const existing = await prisma.userLearnedCourse.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { userId: true },
    });

    if (!existing) throw new HttpError(404, '课程不在我的课程包中');

    await prisma.userLearnedCourse.delete({
      where: { userId_courseId: { userId, courseId } },
    });

    return { success: true };
  }
}
