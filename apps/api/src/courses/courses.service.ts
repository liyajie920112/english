import { Injectable } from '@nestjs/common';
import { type CreateCourseInput, type UpdateCourseInput } from '@english/schemas';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateCourseInput) {
    return this.prisma.course.create({ data: dto });
  }

  findAll() {
    return this.prisma.course.findMany({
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
    return this.prisma.course.findUnique({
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
    return this.prisma.course.update({ where: { id }, data: dto });
  }

  remove(id: number) {
    return this.prisma.course.delete({ where: { id } });
  }
}
