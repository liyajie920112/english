import { type RecordReviewSentenceInput } from '@english/schemas';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export class ReviewBookService {
  async record(userId: number, dto: RecordReviewSentenceInput) {
    const sentence = await prisma.sentence.findUnique({
      where: { id: dto.sentenceId },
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
