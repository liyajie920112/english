import { type CreateUserInput, type UpdateUserInput } from '@english/schemas';
import { decryptPhone, encryptPhone, hashPhone } from '../../lib/auth';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export class UsersService {
  private selectUserFields = {
    id: true,
    name: true,
    phoneHash: true,
    phoneEncrypted: true,
    emailHash: true,
    emailEncrypted: true,
    avatarUrl: true,
    createdAt: true,
    updatedAt: true,
  } as const;

  private toPublicUser(user: {
    id: number;
    name: string;
    phoneHash: string | null;
    phoneEncrypted: string | null;
    emailHash: string | null;
    emailEncrypted: string | null;
    avatarUrl: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    const phone = decryptPhone(user.phoneEncrypted) || '';
    const email = decryptPhone(user.emailEncrypted) || '';
    const account = phone || email || '';
    return {
      id: user.id,
      name: user.name,
      phone: account,
      email: email || null,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async create(dto: CreateUserInput) {
    const user = await prisma.user.create({
      data: {
        name: dto.name,
        phoneHash: hashPhone(dto.phone),
        phoneEncrypted: encryptPhone(dto.phone),
      },
      select: this.selectUserFields,
    });
    return this.toPublicUser(user);
  }

  async findAll() {
    const users = await prisma.user.findMany({
      where: { deletedAt: null },
      select: this.selectUserFields,
      orderBy: { id: 'asc' },
    });
    return users.map((item) => this.toPublicUser(item));
  }

  async findOne(id: number) {
    const user = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: this.selectUserFields,
    });
    return user ? this.toPublicUser(user) : null;
  }

  async update(id: number, dto: UpdateUserInput) {
    const user = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!user) throw new HttpError(404, '用户不存在');
    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.phone !== undefined
          ? {
              phoneHash: hashPhone(dto.phone),
              phoneEncrypted: encryptPhone(dto.phone),
            }
          : {}),
      },
      select: this.selectUserFields,
    });
    return this.toPublicUser(updated);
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
