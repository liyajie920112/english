import { Injectable } from '@nestjs/common';
import { type CreateSentenceInput, type UpdateSentenceInput } from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SentencesService {
  constructor(private readonly prisma: PrismaService) {}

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
    return this.prisma.sentence.create({ data });
  }

  findAll(chapterId?: number) {
    return this.prisma.sentence.findMany({
      where: chapterId ? { chapterId } : undefined,
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
    });
  }

  findOne(id: number) {
    return this.prisma.sentence.findUnique({ where: { id } });
  }

  update(id: number, dto: UpdateSentenceInput) {
    const data: Prisma.SentenceUncheckedUpdateInput = {
      ...dto,
      ...(dto.wordMeta !== undefined
        ? { wordMeta: dto.wordMeta as unknown as Prisma.InputJsonValue }
        : {}),
    };
    return this.prisma.sentence.update({ where: { id }, data });
  }

  remove(id: number) {
    return this.prisma.sentence.delete({ where: { id } });
  }
}
