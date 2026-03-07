import {
  type CreateCourseCategoryInput,
  type UpdateCourseCategoryInput,
} from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

type CategoryRow = Prisma.CourseCategoryGetPayload<{
  include: { _count: { select: { courses: true } } };
}>;

type CategoryTreeNode = CategoryRow & {
  children: CategoryTreeNode[];
};

export class CourseCategoriesService {
  private async assertNoCycle(id: number, parentId: number | null | undefined) {
    if (!parentId) return;
    let currentId: number | null = parentId;
    while (currentId) {
      if (currentId === id) {
        throw new HttpError(400, 'Parent category causes a cycle');
      }
      const current: { parentId: number | null } | null = await prisma.courseCategory.findUnique({
        where: { id: currentId },
        select: { parentId: true },
      });
      currentId = current?.parentId ?? null;
    }
  }

  async create(dto: CreateCourseCategoryInput) {
    const parentId = dto.parentId ?? null;
    if (parentId) {
      const parent = await prisma.courseCategory.findUnique({ where: { id: parentId } });
      if (!parent) throw new HttpError(400, 'Parent category not found');
    }
    return prisma.courseCategory.create({
      data: {
        name: dto.name,
        order: dto.order ?? 0,
        parentId,
      },
    });
  }

  findAll() {
    return prisma.courseCategory.findMany({
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { courses: true, children: true } },
      },
    });
  }

  async findTree() {
    const categories = await prisma.courseCategory.findMany({
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { courses: true } },
      },
    });

    const byParent = new Map<number | null, CategoryRow[]>();
    for (const item of categories) {
      const key = item.parentId ?? null;
      const list = byParent.get(key) || [];
      list.push(item);
      byParent.set(key, list);
    }

    const build = (parentId: number | null): CategoryTreeNode[] =>
      (byParent.get(parentId) || []).map((node) => ({
        ...node,
        children: build(node.id),
      }));

    return build(null);
  }

  async update(id: number, dto: UpdateCourseCategoryInput) {
    const existing = await prisma.courseCategory.findUnique({ where: { id } });
    if (!existing) throw new HttpError(400, 'Category not found');

    if (dto.parentId !== undefined) {
      if (dto.parentId === id) throw new HttpError(400, 'Category cannot be its own parent');
      if (dto.parentId !== null) {
        const parent = await prisma.courseCategory.findUnique({ where: { id: dto.parentId } });
        if (!parent) throw new HttpError(400, 'Parent category not found');
      }
      await this.assertNoCycle(id, dto.parentId);
    }

    return prisma.courseCategory.update({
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
      prisma.courseCategory.count({ where: { parentId: id } }),
      prisma.course.count({ where: { categoryId: id } }),
    ]);
    if (childCount > 0) throw new HttpError(400, 'Please delete child categories first');
    if (courseCount > 0) throw new HttpError(400, 'Please unbind courses first');
    return prisma.courseCategory.delete({ where: { id } });
  }
}
