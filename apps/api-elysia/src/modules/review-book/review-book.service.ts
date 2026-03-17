import { type RecordReviewSentenceInput } from '@english/schemas';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export class ReviewBookService {
  async findByUser(userId: number) {
    return prisma.userReviewSentence.findMany({
      where: {
        userId,
        sentence: {
          deletedAt: null,
          chapter: {
            deletedAt: null,
            course: {
              deletedAt: null,
            },
          },
        },
      },
      orderBy: [{ updatedAt: 'desc' }, { sentenceId: 'desc' }],
      select: {
        sentenceId: true,
        wrongCount: true,
        updatedAt: true,
        sentence: {
          select: {
            englishText: true,
            chineseText: true,
            chapter: {
              select: {
                id: true,
                title: true,
                course: {
                  select: {
                    id: true,
                    title: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  async record(userId: number, dto: RecordReviewSentenceInput) {
    const sentence = await prisma.sentence.findFirst({
      where: {
        id: dto.sentenceId,
        deletedAt: null,
        chapter: {
          deletedAt: null,
          course: {
            deletedAt: null,
          },
        },
      },
      select: { id: true },
    });

    if (!sentence) throw new HttpError(404, '句子不存在');

    await prisma.userReviewSentence.upsert({
      where: {
        userId_sentenceId: {
          userId,
          sentenceId: dto.sentenceId,
        },
      },
      update: {
        wrongCount: Math.max(dto.wrongCount ?? 1, 1),
      },
      create: {
        userId,
        sentenceId: dto.sentenceId,
        wrongCount: Math.max(dto.wrongCount ?? 1, 1),
      },
    });

    return { success: true };
  }
}
