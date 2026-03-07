import { type CreateChapterInput, type UpdateChapterInput } from '@english/schemas';
import { prisma } from '../../lib/prisma';

export class ChaptersService {
  create(dto: CreateChapterInput) {
    return prisma.chapter.create({ data: dto });
  }

  findAll(courseId?: number) {
    return prisma.chapter.findMany({
      where: courseId ? { courseId } : undefined,
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { sentences: true } },
      },
    });
  }

  findOne(id: number) {
    return prisma.chapter.findUnique({
      where: { id },
      include: {
        sentences: {
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        },
      },
    });
  }

  update(id: number, dto: UpdateChapterInput) {
    return prisma.chapter.update({ where: { id }, data: dto });
  }

  remove(id: number) {
    return prisma.chapter.delete({ where: { id } });
  }
}
