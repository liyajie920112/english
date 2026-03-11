import { type LoginInput, type RegisterInput, type UpdateProfileInput } from '@english/schemas';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { createSessionToken, extractBearerToken, hashPassword, verifyPassword } from '../../lib/auth';

function publicUser(user: {
  id: number;
  name: string;
  email: string;
  avatarUrl: string | null;
  ignoreCase: boolean;
  ignorePersonNames: boolean;
  autoShowAnswerAfter: number | null;
  autoAddReviewAfter: number | null;
  practiceDifficulty: string;
  passwordHash?: string;
}) {
  const { passwordHash: _passwordHash, ...safeUser } = user;
  return safeUser;
}

export class AuthService {
  async register(dto: RegisterInput) {
    const exists = await prisma.user.findUnique({ where: { email: dto.email } });
    if (exists) throw new HttpError(409, '邮箱已被注册');

    const user = await prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        avatarUrl: dto.avatarUrl ?? null,
        passwordHash: hashPassword(dto.password),
      },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        ignoreCase: true,
        ignorePersonNames: true,
        autoShowAnswerAfter: true,
        autoAddReviewAfter: true,
        practiceDifficulty: true,
      },
    });

    const token = await this.createSession(user.id);
    return { token, user: publicUser(user) };
  }

  async login(dto: LoginInput) {
    const user = await prisma.user.findUnique({
      where: { email: dto.email },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        ignoreCase: true,
        ignorePersonNames: true,
        autoShowAnswerAfter: true,
        autoAddReviewAfter: true,
        practiceDifficulty: true,
        passwordHash: true,
      },
    });

    if (!user?.passwordHash || !verifyPassword(dto.password, user.passwordHash)) {
      throw new HttpError(401, '邮箱或密码错误');
    }

    const token = await this.createSession(user.id);
    return { token, user: publicUser(user) };
  }

  async me(authorization?: string | null) {
    const user = await this.requireUser(authorization);
    return publicUser(user);
  }

  async updateMe(authorization: string | null | undefined, dto: UpdateProfileInput) {
    const user = await this.requireUser(authorization);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl ?? null } : {}),
        ...(dto.ignoreCase !== undefined ? { ignoreCase: dto.ignoreCase } : {}),
        ...(dto.ignorePersonNames !== undefined ? { ignorePersonNames: dto.ignorePersonNames } : {}),
        ...(dto.autoShowAnswerAfter !== undefined ? { autoShowAnswerAfter: dto.autoShowAnswerAfter } : {}),
        ...(dto.autoAddReviewAfter !== undefined ? { autoAddReviewAfter: dto.autoAddReviewAfter } : {}),
        ...(dto.practiceDifficulty !== undefined ? { practiceDifficulty: dto.practiceDifficulty } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        ignoreCase: true,
        ignorePersonNames: true,
        autoShowAnswerAfter: true,
        autoAddReviewAfter: true,
        practiceDifficulty: true,
      },
    });
    return publicUser(updated);
  }

  async logout(authorization?: string | null) {
    const token = extractBearerToken(authorization);
    if (!token) throw new HttpError(401, '未登录');
    await prisma.userSession.deleteMany({ where: { token } });
    return { success: true };
  }

  async requireUser(authorization?: string | null) {
    const token = extractBearerToken(authorization);
    if (!token) throw new HttpError(401, '未登录');

    const session = await prisma.userSession.findUnique({
      where: { token },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            ignoreCase: true,
            ignorePersonNames: true,
            autoShowAnswerAfter: true,
            autoAddReviewAfter: true,
            practiceDifficulty: true,
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date()) {
      throw new HttpError(401, '登录已失效');
    }

    return session.user;
  }

  private async createSession(userId: number) {
    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
    await prisma.userSession.create({ data: { token, userId, expiresAt } });
    return token;
  }
}
