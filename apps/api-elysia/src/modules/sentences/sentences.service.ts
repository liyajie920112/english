import { type CreateSentenceInput, type UpdateSentenceInput } from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { toSentenceApiShape } from './sentence-structure';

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
      analysis: dto.analysis,
      order: dto.order,
      chapterId: dto.chapterId,
      ...(dto.wordMeta !== undefined
        ? { wordMeta: dto.wordMeta as unknown as Prisma.InputJsonValue }
        : {}),
      ...(dto.learningUnits !== undefined
        ? { learningUnits: dto.learningUnits as unknown as Prisma.InputJsonValue }
        : {}),
      ...(dto.teachingNotes !== undefined
        ? { teachingNotes: dto.teachingNotes as unknown as Prisma.InputJsonValue }
        : {}),
    };
    const created = await prisma.sentence.create({ data });
    return toSentenceApiShape(created);
  }

  async findAll(chapterId?: number) {
    const sentences = await prisma.sentence.findMany({
      where: {
        deletedAt: null,
        ...(chapterId ? { chapterId } : {}),
      },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
    });
    return sentences.map((sentence) => toSentenceApiShape(sentence));
  }

  async findOne(id: number) {
    const sentence = await prisma.sentence.findFirst({ where: { id, deletedAt: null } });
    return sentence ? toSentenceApiShape(sentence) : null;
  }

  async update(id: number, dto: UpdateSentenceInput) {
    const sentence = await prisma.sentence.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!sentence) throw new HttpError(404, '句子不存在');

    if (dto.chapterId) {
      const chapter = await prisma.chapter.findFirst({
        where: { id: dto.chapterId, deletedAt: null },
        select: { id: true },
      });
      if (!chapter) throw new HttpError(404, '所属章节不存在');
    }

    const { wordMeta, learningUnits, teachingNotes, ...rest } = dto;
    const data: Prisma.SentenceUncheckedUpdateInput = {
      ...rest,
      ...(wordMeta !== undefined
        ? { wordMeta: wordMeta as unknown as Prisma.InputJsonValue }
        : {}),
      ...(learningUnits !== undefined
        ? { learningUnits: learningUnits as unknown as Prisma.InputJsonValue }
        : {}),
      ...(teachingNotes !== undefined
        ? { teachingNotes: teachingNotes as unknown as Prisma.InputJsonValue }
        : {}),
    };
    const updated = await prisma.sentence.update({ where: { id }, data });
    return toSentenceApiShape(updated);
  }

  remove(id: number) {
    return prisma.sentence.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
