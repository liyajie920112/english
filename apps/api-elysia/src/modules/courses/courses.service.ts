import { type CreateCourseInput, type UpdateCourseInput } from '@english/schemas';
import { prisma } from '../../lib/prisma';

export class CoursesService {
  create(dto: CreateCourseInput) {
    return prisma.course.create({ data: dto });
  }

  findAll() {
    return prisma.course.findMany({
      orderBy: { id: 'asc' },
      include: {
        category: true,
        chapters: {
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            _count: { select: { sentences: true } },
          },
        },
      },
    });
  }

  findOne(id: number) {
    return prisma.course.findUnique({
      where: { id },
      include: {
        category: true,
        chapters: {
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            sentences: {
              orderBy: [{ order: 'asc' }, { id: 'asc' }],
            },
          },
        },
      },
    });
  }

  update(id: number, dto: UpdateCourseInput) {
    return prisma.course.update({ where: { id }, data: dto });
  }

  remove(id: number) {
    return prisma.course.delete({ where: { id } });
  }
}
