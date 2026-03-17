import { type CreateSentenceInput, type UpdateSentenceInput } from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export class SentencesService {
  async create(dto: CreateSentenceInput) {
    const chapter = await prisma.chapter.findFirst({
      where: { id: dto.chapterId, deletedAt: null },
      select: { id: true },
    });
    if (!chapter) throw new HttpError(404, '所属章节不存在');

    const data: Prisma.SentenceUncheckedCreateInput = {
      englishText: dto.englishText,
      chineseText: dto.chineseText,
      audioUrl: dto.audioUrl,
      order: dto.order,
      chapterId: dto.chapterId,
      ...(dto.wordMeta !== undefined
        ? { wordMeta: dto.wordMeta as unknown as Prisma.InputJsonValue }
        : {}),
      ...(dto.practiceUnits !== undefined
        ? { practiceUnits: dto.practiceUnits as unknown as Prisma.InputJsonValue }
        : {}),
    };
    return prisma.sentence.create({ data });
  }

  findAll(chapterId?: number) {
    return prisma.sentence.findMany({
      where: {
        deletedAt: null,
        ...(chapterId ? { chapterId } : {}),
      },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
    });
  }

  findOne(id: number) {
    return prisma.sentence.findFirst({ where: { id, deletedAt: null } });
  }

  async update(id: number, dto: UpdateSentenceInput) {
    const sentence = await prisma.sentence.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!sentence) throw new HttpError(404, '句子不存在');

    if (dto.chapterId) {
      const chapter = await prisma.chapter.findFirst({
        where: { id: dto.chapterId, deletedAt: null },
        select: { id: true },
      });
      if (!chapter) throw new HttpError(404, '所属章节不存在');
    }

    const { wordMeta, practiceUnits, ...rest } = dto;
    const data: Prisma.SentenceUncheckedUpdateInput = {
      ...rest,
      ...(wordMeta !== undefined
        ? { wordMeta: wordMeta as unknown as Prisma.InputJsonValue }
        : {}),
      ...(practiceUnits !== undefined
        ? { practiceUnits: practiceUnits as unknown as Prisma.InputJsonValue }
        : {}),
    };
    return prisma.sentence.update({ where: { id }, data });
  }

  remove(id: number) {
    return prisma.sentence.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
