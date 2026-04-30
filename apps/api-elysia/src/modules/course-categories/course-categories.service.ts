import {
  type CreateCourseCategoryInput,
  type UpdateCourseCategoryInput,
} from '@english/schemas';
import type { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { createUniqueCategoryPublicId } from '../../lib/public-id';

type CategoryRow = Prisma.CourseCategoryGetPayload<{
  include: { _count: { select: { courses: true } } };
}>;

type CategoryTreeNode = CategoryRow & {
  children: CategoryTreeNode[];
};

type PublicCategoryTreeNode = {
  publicId: string;
  code: string;
  name: string;
  order: number;
  children: PublicCategoryTreeNode[];
};

export class CourseCategoriesService {
  private async assertNoCycle(id: number, parentId: number | null | undefined) {
    if (!parentId) return;
    let currentId: number | null = parentId;
    while (currentId) {
      if (currentId === id) {
        throw new HttpError(400, '父级分类不能形成循环');
      }
      const current: { parentId: number | null } | null = await prisma.courseCategory.findFirst({
        where: { id: currentId, deletedAt: null },
        select: { parentId: true },
      });
      currentId = current?.parentId ?? null;
    }
  }

  async create(dto: CreateCourseCategoryInput) {
    const parentId = dto.parentId ?? null;
    if (parentId) {
      const parent = await prisma.courseCategory.findFirst({
        where: { id: parentId, deletedAt: null },
      });
      if (!parent) throw new HttpError(400, '父级分类不存在');
    }
    return prisma.courseCategory.create({
      data: {
        publicId: await createUniqueCategoryPublicId(),
        code: dto.code,
        name: dto.name,
        order: dto.order ?? 0,
        parentId,
      },
    });
  }

  findAll() {
    return prisma.courseCategory.findMany({
      where: { deletedAt: null },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { courses: true, children: true } },
      },
    });
  }

  async findTree() {
    const categories = await prisma.courseCategory.findMany({
      where: { deletedAt: null },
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

  async findPublicTree() {
    const tree = await this.findTree();
    const toPublicNode = (node: CategoryTreeNode): PublicCategoryTreeNode | null => {
      if (!node.publicId) return null;
      return {
        publicId: node.publicId,
        code: node.code,
        name: node.name,
        order: node.order,
        children: node.children.map(toPublicNode).filter((item): item is PublicCategoryTreeNode => Boolean(item)),
      };
    };

    return tree.map(toPublicNode).filter((item): item is PublicCategoryTreeNode => Boolean(item));
  }

  async update(id: number, dto: UpdateCourseCategoryInput) {
    const existing = await prisma.courseCategory.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new HttpError(400, '分类不存在');

    if (dto.parentId !== undefined) {
      if (dto.parentId === id) throw new HttpError(400, '分类不能设置自己为父级');
      if (dto.parentId !== null) {
        const parent = await prisma.courseCategory.findFirst({
          where: { id: dto.parentId, deletedAt: null },
        });
        if (!parent) throw new HttpError(400, '父级分类不存在');
      }
      await this.assertNoCycle(id, dto.parentId);
    }

    return prisma.courseCategory.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        order: dto.order,
        parentId: dto.parentId,
      },
    });
  }

  async remove(id: number) {
    const [childCount, courseCount] = await Promise.all([
      prisma.courseCategory.count({ where: { parentId: id, deletedAt: null } }),
      prisma.course.count({ where: { categoryId: id, deletedAt: null } }),
    ]);
    if (childCount > 0) throw new HttpError(400, '该分类下仍有关联子分类，请先删除子分类');
    if (courseCount > 0) throw new HttpError(400, '该分类下仍有关联课程，请先删除课程');
    return prisma.courseCategory.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
