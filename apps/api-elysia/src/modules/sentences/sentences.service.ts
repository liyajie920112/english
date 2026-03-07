import { type CreateSentenceInput, type UpdateSentenceInput } from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';

export class SentencesService {
  create(dto: CreateSentenceInput) {
    const data: Prisma.SentenceUncheckedCreateInput = {
      englishText: dto.englishText,
      chineseText: dto.chineseText,
      audioUrl: dto.audioUrl,
      order: dto.order,
      chapterId: dto.chapterId,
      ...(dto.wordMeta !== undefined
        ? { wordMeta: dto.wordMeta as unknown as Prisma.InputJsonValue }
        : {}),
    };
    return prisma.sentence.create({ data });
  }

  findAll(chapterId?: number) {
    return prisma.sentence.findMany({
      where: chapterId ? { chapterId } : undefined,
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
    });
  }

  findOne(id: number) {
    return prisma.sentence.findUnique({ where: { id } });
  }

  update(id: number, dto: UpdateSentenceInput) {
    const data: Prisma.SentenceUncheckedUpdateInput = {
      ...dto,
      ...(dto.wordMeta !== undefined
        ? { wordMeta: dto.wordMeta as unknown as Prisma.InputJsonValue }
        : {}),
    };
    return prisma.sentence.update({ where: { id }, data });
  }

  remove(id: number) {
    return prisma.sentence.delete({ where: { id } });
  }
}
