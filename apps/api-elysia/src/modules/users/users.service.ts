import { type CreateUserInput, type UpdateUserInput } from '@english/schemas';
import { prisma } from '../../lib/prisma';

export class UsersService {
  create(dto: CreateUserInput) {
    return prisma.user.create({ data: dto });
  }

  findAll() {
    return prisma.user.findMany({ orderBy: { id: 'asc' } });
  }

  findOne(id: number) {
    return prisma.user.findUnique({ where: { id } });
  }

  update(id: number, dto: UpdateUserInput) {
    return prisma.user.update({ where: { id }, data: dto });
  }

  remove(id: number) {
    return prisma.user.delete({ where: { id } });
  }
}
