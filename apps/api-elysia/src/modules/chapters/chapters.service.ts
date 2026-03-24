import { type CreateChapterInput, type UpdateChapterInput } from '@english/schemas';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { toSentenceApiShape } from '../sentences/sentence-structure';

export class ChaptersService {
  async create(dto: CreateChapterInput) {
    const course = await prisma.course.findFirst({
      where: { id: dto.courseId, deletedAt: null },
      select: { id: true },
    });
    if (!course) throw new HttpError(404, '所属课程不存在');

    return prisma.chapter.create({ data: dto });
  }

  findAll(courseId?: number) {
    return prisma.chapter.findMany({
      where: {
        deletedAt: null,
        ...(courseId ? { courseId } : {}),
      },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { sentences: true } },
      },
    });
  }

  async findOne(id: number) {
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
}
