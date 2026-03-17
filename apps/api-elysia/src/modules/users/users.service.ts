import { type CreateUserInput, type UpdateUserInput } from '@english/schemas';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export class UsersService {
  create(dto: CreateUserInput) {
    return prisma.user.create({ data: dto });
  }

  findAll() {
    return prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: { id: 'asc' },
    });
  }

  findOne(id: number) {
    return prisma.user.findFirst({ where: { id, deletedAt: null } });
  }

  async update(id: number, dto: UpdateUserInput) {
    const user = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!user) throw new HttpError(404, '用户不存在');
    return prisma.user.update({ where: { id }, data: dto });
  }

  async remove(id: number) {
    const user = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!user) throw new HttpError(404, '用户不存在');

    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        data: { deletedAt: new Date() },
      }),
      prisma.userSession.deleteMany({ where: { userId: id } }),
    ]);

    return { success: true };
  }
}
