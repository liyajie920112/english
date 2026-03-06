import { Injectable } from '@nestjs/common';
import { type CreateChapterInput, type UpdateChapterInput } from '@english/schemas';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ChaptersService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateChapterInput) {
    return this.prisma.chapter.create({ data: dto });
  }

  findAll(courseId?: number) {
    return this.prisma.chapter.findMany({
      where: courseId ? { courseId } : undefined,
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { sentences: true } },
      },
    });
  }

  findOne(id: number) {
    return this.prisma.chapter.findUnique({
      where: { id },
      include: {
        sentences: {
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        },
      },
    });
  }

  update(id: number, dto: UpdateChapterInput) {
    return this.prisma.chapter.update({ where: { id }, data: dto });
  }

  remove(id: number) {
    return this.prisma.chapter.delete({ where: { id } });
  }
}
