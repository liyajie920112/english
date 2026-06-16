import { COURSE_PUBLISH_STATUS, type CreateChapterInput, type MergeChaptersInput, type UpdateChapterInput } from '@english/schemas';
import { CHAPTER_SECURE_PUBLISH_STATUS } from '../../constants/chapter-secure-status';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { createUniqueChapterPublicId } from '../../lib/public-id';
import { toSentenceApiShape } from '../sentences/sentence-structure';

export class ChaptersService {
  async create(dto: CreateChapterInput) {
    const course = await prisma.course.findFirst({
      where: { id: dto.courseId, deletedAt: null },
      select: { id: true },
    });
    if (!course) throw new HttpError(404, '所属课程不存在');

    return prisma.chapter.create({ data: { ...dto, publicId: await createUniqueChapterPublicId() } });
  }

  findAllAdmin(courseId?: number) {
    return prisma.chapter.findMany({
      where: {
        deletedAt: null,
        ...(courseId ? { courseId } : {}),
      },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { sentences: { where: { deletedAt: null } } } },
      },
    });
  }

  async findAllPublic(coursePublicId?: string) {
    const chapters = await prisma.chapter.findMany({
      where: {
        deletedAt: null,
        publicId: { not: null },
        ...(coursePublicId
          ? {
              course: {
                publicId: coursePublicId,
                deletedAt: null,
                publishStatus: COURSE_PUBLISH_STATUS.PUBLISHED,
              },
            }
          : {
              course: {
                deletedAt: null,
                publishStatus: COURSE_PUBLISH_STATUS.PUBLISHED,
              },
            }),
      },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { sentences: { where: { deletedAt: null } } } },
        course: { select: { publicId: true } },
      },
    });
    return chapters.map(({ _count, course, ...chapter }) => ({
      publicId: chapter.publicId,
      title: chapter.title,
      description: chapter.description,
      order: chapter.order,
      securePublishStatus: chapter.securePublishStatus,
      coursePublicId: course.publicId,
      sentenceCount: _count?.sentences ?? 0,
    }));
  }

  async findOneAdmin(id: number) {
    const chapter = await prisma.chapter.findFirst({
      where: { id, deletedAt: null },
      include: {
        sentences: {
          where: { deletedAt: null },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        },
      },
    });
    return chapter
      ? {
          ...chapter,
          sentences: chapter.sentences.map((sentence) => toSentenceApiShape(sentence)),
        }
      : null;
  }

  async update(id: number, dto: UpdateChapterInput) {
    const chapter = await prisma.chapter.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!chapter) throw new HttpError(404, '章节不存在');

    if (dto.courseId) {
      const course = await prisma.course.findFirst({
        where: { id: dto.courseId, deletedAt: null },
        select: { id: true },
      });
      if (!course) throw new HttpError(404, '所属课程不存在');
    }

    return prisma.chapter.update({ where: { id }, data: dto });
  }

  async remove(id: number) {
    const chapter = await prisma.chapter.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!chapter) throw new HttpError(404, '章节不存在');

    const sentenceCount = await prisma.sentence.count({
      where: { chapterId: id, deletedAt: null },
    });
    if (sentenceCount > 0) {
      throw new HttpError(400, '该章节下仍有关联句子，请先删除句子');
    }

    return prisma.chapter.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async merge(dto: MergeChaptersInput) {
    const sourceChapterIds = [...new Set(dto.sourceChapterIds)];
    if (sourceChapterIds.length === 0) {
      throw new HttpError(400, '至少选择一个源章节');
    }
    if (sourceChapterIds.includes(dto.targetChapterId)) {
      throw new HttpError(400, '目标章节不能包含在源章节中');
    }

    return prisma.$transaction(async (tx) => {
      const chapters = await tx.chapter.findMany({
        where: {
          id: { in: [dto.targetChapterId, ...sourceChapterIds] },
          deletedAt: null,
        },
        select: {
          id: true,
          publicId: true,
          title: true,
          order: true,
          courseId: true,
        },
      });

      const targetChapter = chapters.find((item) => item.id === dto.targetChapterId);
      if (!targetChapter) {
        throw new HttpError(404, '目标章节不存在');
      }

      const sourceChapters = chapters.filter((item) => sourceChapterIds.includes(item.id));
      if (sourceChapters.length !== sourceChapterIds.length) {
        throw new HttpError(404, '部分源章节不存在');
      }

      const hasCrossCourse = sourceChapters.some((item) => item.courseId !== targetChapter.courseId);
      if (hasCrossCourse) {
        throw new HttpError(400, '仅支持合并同一课程内的章节');
      }

      const targetSentences = await tx.sentence.findMany({
        where: { chapterId: targetChapter.id, deletedAt: null },
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
        select: { id: true, order: true },
      });
      let nextOrder = targetSentences.reduce((max, item) => Math.max(max, item.order), 0);

      const orderedSourceChapters = [...sourceChapters].sort((a, b) => a.order - b.order || a.id - b.id);
      const sourceSentences = await tx.sentence.findMany({
        where: {
          chapterId: { in: orderedSourceChapters.map((item) => item.id) },
          deletedAt: null,
        },
        orderBy: [{ chapterId: 'asc' }, { order: 'asc' }, { id: 'asc' }],
        select: { id: true, chapterId: true, order: true },
      });

      const chapterSortRank = new Map(orderedSourceChapters.map((item, index) => [item.id, index]));
      const orderedSourceSentences = [...sourceSentences].sort((a, b) => {
        const chapterRankDiff = (chapterSortRank.get(a.chapterId) || 0) - (chapterSortRank.get(b.chapterId) || 0);
        if (chapterRankDiff !== 0) return chapterRankDiff;
        return a.order - b.order || a.id - b.id;
      });

      for (const sentence of orderedSourceSentences) {
        nextOrder += 1;
        await tx.sentence.update({
          where: { id: sentence.id },
          data: {
            chapterId: targetChapter.id,
            order: nextOrder,
          },
        });
      }

      await tx.chapter.update({
        where: { id: targetChapter.id },
        data: { securePublishStatus: CHAPTER_SECURE_PUBLISH_STATUS.UNPUBLISHED },
      });

      await tx.chapter.updateMany({
        where: { id: { in: orderedSourceChapters.map((item) => item.id) }, deletedAt: null },
        data: { deletedAt: new Date() },
      });

      return {
        targetChapterId: targetChapter.id,
        targetChapterPublicId: targetChapter.publicId,
        targetChapterTitle: targetChapter.title,
        sourceChapterIds: orderedSourceChapters.map((item) => item.id),
        sourceChapterTitles: orderedSourceChapters.map((item) => item.title),
        movedSentenceCount: orderedSourceSentences.length,
        deletedChapterCount: orderedSourceChapters.length,
      };
    });
  }
}
