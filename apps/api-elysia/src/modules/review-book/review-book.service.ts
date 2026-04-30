import { type RecordReviewSentenceByPublicIdInput, type RecordReviewSentenceInput } from '@english/schemas';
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
        wrongCount: true,
        updatedAt: true,
        sentence: {
          select: {
            publicId: true,
            englishText: true,
            chineseText: true,
            chapter: {
              select: {
                publicId: true,
                title: true,
                course: {
                  select: {
                    publicId: true,
                    title: true,
                  },
                },
              },
            },
          },
        },
      },
    }).then((items) =>
      items.map((item) => ({
        sentencePublicId: item.sentence.publicId,
        wrongCount: item.wrongCount,
        updatedAt: item.updatedAt,
        sentence: item.sentence,
      })),
    );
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

  async recordByPublicId(userId: number, dto: RecordReviewSentenceByPublicIdInput) {
    const sentence = await prisma.sentence.findFirst({
      where: {
        publicId: dto.sentencePublicId,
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
    return this.record(userId, { sentenceId: sentence.id, wrongCount: dto.wrongCount });
  }
}
