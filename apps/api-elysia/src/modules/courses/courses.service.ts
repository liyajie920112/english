import { HttpError } from '../../lib/http';
import { COURSE_PUBLISH_STATUS, type CreateCourseInput, type UpdateCourseInput } from '@english/schemas';
import { prisma } from '../../lib/prisma';
import { createUniqueCoursePublicId } from '../../lib/public-id';
import { StorageService } from '../storage/storage.service';
import { CHAPTER_SECURE_PUBLISH_STATUS } from '../../constants/chapter-secure-status';
import type { Prisma } from '@prisma/client';

type PublicCourseListQuery = {
  page?: number;
  pageSize?: number;
  keyword?: string;
  categoryPublicId?: string;
};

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
              select: { sentences: { where: { deletedAt: null } } },
            },
          },
        },
      },
    });
    return Promise.all(courses.map((course) => this.attachCoverUrl(this.normalizeCourseChapters(course))));
  }

  async findAllPublic(query: PublicCourseListQuery = {}) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 24;
    const categoryIds = query.categoryPublicId ? await this.resolveCategoryTreeIds(query.categoryPublicId) : undefined;
    const keyword = query.keyword?.trim();
    const where: Prisma.CourseWhereInput = {
      deletedAt: null,
      publicId: { not: null },
      publishStatus: COURSE_PUBLISH_STATUS.PUBLISHED,
      ...(keyword
        ? {
            OR: [
              { title: { contains: keyword, mode: 'insensitive' } },
              { description: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(categoryIds ? { categoryId: { in: categoryIds } } : {}),
    };

    const [total, courses] = await prisma.$transaction([
      prisma.course.count({ where }),
      prisma.course.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
      orderBy: { id: 'asc' },
      include: {
        category: true,
        chapters: {
          where: { deletedAt: null, publicId: { not: null } },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            _count: {
              select: { sentences: { where: { deletedAt: null } } },
            },
          },
        },
      },
      }),
    ]);
    const withCoverUrl = await Promise.all(courses.map((course) => this.attachCoverUrl(this.normalizeCourseChapters(course))));
    return {
      items: withCoverUrl.map((course) => this.toPublicCourse(course)),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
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
              select: { sentences: { where: { deletedAt: null } } },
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
      where: { publicId, deletedAt: null, publishStatus: COURSE_PUBLISH_STATUS.PUBLISHED },
      include: {
        category: true,
        chapters: {
          where: { deletedAt: null, publicId: { not: null } },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            _count: {
              select: { sentences: { where: { deletedAt: null } } },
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
      categoryPublicId:
        course.category && typeof course.category === 'object' && 'publicId' in course.category
          ? (course.category as { publicId?: string | null }).publicId
          : null,
      chapters: (course.chapters || []).map((chapter) => this.toPublicChapter(chapter as Record<string, unknown>)),
    };
  }

  private toPublicChapter(chapter: Record<string, unknown>) {
    return {
      publicId: chapter.publicId,
      title: chapter.title,
      description: chapter.description,
      order: chapter.order,
      securePublishStatus: chapter.securePublishStatus ?? CHAPTER_SECURE_PUBLISH_STATUS.UNPUBLISHED,
      sentenceCount: chapter.sentenceCount ?? 0,
    };
  }

  private async resolveCategoryTreeIds(categoryPublicId: string) {
    const categories = await prisma.courseCategory.findMany({
      where: { deletedAt: null },
      select: { id: true, publicId: true, parentId: true },
    });
    const rootCategory = categories.find((category) => category.publicId === categoryPublicId);
    if (!rootCategory) return [];

    const childrenByParent = new Map<number, number[]>();

    for (const category of categories) {
      if (category.parentId == null) continue;
      const children = childrenByParent.get(category.parentId) || [];
      children.push(category.id);
      childrenByParent.set(category.parentId, children);
    }

    const ids: number[] = [];
    const stack = [rootCategory.id];
    while (stack.length) {
      const id = stack.pop();
      if (!id || ids.includes(id)) continue;
      ids.push(id);
      stack.push(...(childrenByParent.get(id) || []));
    }

    return ids;
  }
}
