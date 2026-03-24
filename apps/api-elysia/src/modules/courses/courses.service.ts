import { HttpError } from '../../lib/http';
import { type CreateCourseInput, type UpdateCourseInput } from '@english/schemas';
import { prisma } from '../../lib/prisma';
import { StorageService } from '../storage/storage.service';
import { toSentenceApiShape } from '../sentences/sentence-structure';

export class CoursesService {
  private readonly storageService = new StorageService();

  async create(dto: CreateCourseInput) {
    if (dto.categoryId) {
      const category = await prisma.courseCategory.findFirst({
        where: { id: dto.categoryId, deletedAt: null },
        select: { id: true },
      });
      if (!category) throw new HttpError(404, '课程分类不存在');
    }
    const course = await prisma.course.create({ data: dto });
    return this.attachCoverUrl(course);
  }

  async findAll() {
    const courses = await prisma.course.findMany({
      where: { deletedAt: null },
      orderBy: { id: 'asc' },
      include: {
        category: true,
        chapters: {
          where: { deletedAt: null },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            _count: {
              select: { sentences: true },
            },
          },
        },
      },
    });
    return Promise.all(courses.map((course) => this.attachCoverUrl(course)));
  }

  async findOne(id: number) {
    const course = await prisma.course.findFirst({
      where: { id, deletedAt: null },
      include: {
        category: true,
        chapters: {
          where: { deletedAt: null },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            sentences: {
              where: { deletedAt: null },
              orderBy: [{ order: 'asc' }, { id: 'asc' }],
            },
          },
        },
      },
    });
    if (!course) return null;
    const normalized = {
      ...course,
      chapters: course.chapters.map((chapter) => ({
        ...chapter,
        sentences: chapter.sentences.map((sentence) => toSentenceApiShape(sentence)),
      })),
    };
    return this.attachCoverUrl(normalized);
  }

  async update(id: number, dto: UpdateCourseInput) {
    const course = await prisma.course.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!course) throw new HttpError(404, '课程不存在');

    if (dto.categoryId) {
      const category = await prisma.courseCategory.findFirst({
        where: { id: dto.categoryId, deletedAt: null },
        select: { id: true },
      });
      if (!category) throw new HttpError(404, '课程分类不存在');
    }

    const updated = await prisma.course.update({ where: { id }, data: dto });
    return this.attachCoverUrl(updated);
  }

  async remove(id: number) {
    const course = await prisma.course.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!course) throw new HttpError(404, '课程不存在');

    const chapterCount = await prisma.chapter.count({
      where: { courseId: id, deletedAt: null },
    });
    if (chapterCount > 0) {
      throw new HttpError(400, '该课程下仍有关联章节，请先删除章节');
    }

    return prisma.course.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  private async attachCoverUrl<T extends { coverKey?: string | null }>(course: T) {
    if (!course.coverKey) {
      return {
        ...course,
        coverUrl: null,
      };
    }

    return {
      ...course,
      coverUrl: await this.storageService.getSignedObjectUrl(course.coverKey),
    };
  }
}
