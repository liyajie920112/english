import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type CreateCourseCategoryInput,
  type UpdateCourseCategoryInput,
} from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type CategoryRow = Prisma.CourseCategoryGetPayload<{
  include: { _count: { select: { courses: true } } };
}>;

type CategoryTreeNode = CategoryRow & {
  children: CategoryTreeNode[];
};

@Injectable()
export class CourseCategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertNoCycle(id: number, parentId: number | null | undefined) {
    if (!parentId) return;
    let currentId: number | null = parentId;
    while (currentId) {
      if (currentId === id) {
        throw new BadRequestException('Parent category causes a cycle');
      }
      const current: { parentId: number | null } | null = await this.prisma.courseCategory.findUnique({
        where: { id: currentId },
        select: { parentId: true },
      });
      currentId = current?.parentId ?? null;
    }
  }

  async create(dto: CreateCourseCategoryInput) {
    const parentId = dto.parentId ?? null;
    if (parentId) {
      const parent = await this.prisma.courseCategory.findUnique({ where: { id: parentId } });
      if (!parent) throw new BadRequestException('Parent category not found');
    }
    return this.prisma.courseCategory.create({
      data: {
        name: dto.name,
        order: dto.order ?? 0,
        parentId,
      },
    });
  }

  findAll() {
    return this.prisma.courseCategory.findMany({
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { courses: true, children: true } },
      },
    });
  }

  async findTree() {
    const categories = await this.prisma.courseCategory.findMany({
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { courses: true } },
      },
    });

    const byParent = new Map<number | null, CategoryRow[]>();
    for (const item of categories) {
      const key = item.parentId ?? null;
      const arr = byParent.get(key) || [];
      arr.push(item);
      byParent.set(key, arr);
    }

    const build = (parentId: number | null): CategoryTreeNode[] =>
      (byParent.get(parentId) || []).map((node) => ({
        ...node,
        children: build(node.id),
      }));

    return build(null);
  }

  async update(id: number, dto: UpdateCourseCategoryInput) {
    const existing = await this.prisma.courseCategory.findUnique({ where: { id } });
    if (!existing) throw new BadRequestException('Category not found');

    if (dto.parentId !== undefined) {
      if (dto.parentId === id) throw new BadRequestException('Category cannot be its own parent');
      if (dto.parentId !== null) {
        const parent = await this.prisma.courseCategory.findUnique({ where: { id: dto.parentId } });
        if (!parent) throw new BadRequestException('Parent category not found');
      }
      await this.assertNoCycle(id, dto.parentId);
    }

    return this.prisma.courseCategory.update({
      where: { id },
      data: {
        name: dto.name,
        order: dto.order,
        parentId: dto.parentId,
      },
    });
  }

  async remove(id: number) {
    const [childCount, courseCount] = await Promise.all([
      this.prisma.courseCategory.count({ where: { parentId: id } }),
      this.prisma.course.count({ where: { categoryId: id } }),
    ]);
    if (childCount > 0) throw new BadRequestException('Please delete child categories first');
    if (courseCount > 0) throw new BadRequestException('Please unbind courses first');
    return this.prisma.courseCategory.delete({ where: { id } });
  }
}
