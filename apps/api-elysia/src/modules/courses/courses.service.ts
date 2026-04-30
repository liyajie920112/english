import { HttpError } from '../../lib/http';
import { type CreateCourseInput, type UpdateCourseInput } from '@english/schemas';
import { prisma } from '../../lib/prisma';
import { createUniqueCoursePublicId } from '../../lib/public-id';
import { StorageService } from '../storage/storage.service';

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
    const course = await prisma.course.create({ data: { ...dto, publicId: await createUniqueCoursePublicId() } });
    return this.attachCoverUrl(course);
  }

  async findAllAdmin() {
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
    return Promise.all(courses.map((course) => this.attachCoverUrl(this.normalizeCourseChapters(course))));
  }

  async findAllPublic() {
    const courses = await prisma.course.findMany({
      where: { deletedAt: null, publicId: { not: null } },
      orderBy: { id: 'asc' },
      include: {
        category: true,
        chapters: {
          where: { deletedAt: null, publicId: { not: null } },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            _count: {
              select: { sentences: true },
            },
          },
        },
      },
    });
    const withCoverUrl = await Promise.all(courses.map((course) => this.attachCoverUrl(this.normalizeCourseChapters(course))));
    return withCoverUrl.map((course) => this.toPublicCourse(course));
  }

  async findOneAdmin(id: number) {
    const course = await prisma.course.findFirst({
      where: { id, deletedAt: null },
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
    if (!course) return null;
    return this.attachCoverUrl(this.normalizeCourseChapters(course));
  }

  async findOnePublic(publicId: string) {
    const course = await prisma.course.findFirst({
      where: { publicId, deletedAt: null },
      include: {
        category: true,
        chapters: {
          where: { deletedAt: null, publicId: { not: null } },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            _count: {
              select: { sentences: true },
            },
          },
        },
      },
    });
    if (!course) return null;
    const withCoverUrl = await this.attachCoverUrl(this.normalizeCourseChapters(course));
    return this.toPublicCourse(withCoverUrl);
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
      coverUrl: this.storageService.getPublicObjectUrl(course.coverKey),
    };
  }

  private normalizeCourseChapters<T extends { chapters?: unknown[] }>(course: T) {
    return {
      ...course,
      chapters: (course.chapters || []).map((chapter) => {
        const chapterWithCount = chapter as Record<string, unknown> & { _count?: { sentences?: number } };
        const { _count, ...rest } = chapterWithCount;
        return {
          ...rest,
          sentenceCount: _count?.sentences ?? 0,
        };
      }),
    };
  }

  private toPublicCourse(course: Record<string, unknown> & { chapters?: unknown[]; category?: unknown; coverUrl?: string | null }) {
    return {
      publicId: course.publicId,
      title: course.title,
      description: course.description,
      coverUrl: course.coverUrl ?? null,
      categoryId: course.categoryId,
      category: course.category,
      chapters: (course.chapters || []).map((chapter) => this.toPublicChapter(chapter as Record<string, unknown>)),
    };
  }

  private toPublicChapter(chapter: Record<string, unknown>) {
    return {
      publicId: chapter.publicId,
      title: chapter.title,
      description: chapter.description,
      order: chapter.order,
      sentenceCount: chapter.sentenceCount ?? 0,
    };
  }
}
