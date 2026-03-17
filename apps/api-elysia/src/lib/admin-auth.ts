import { Elysia } from 'elysia';
import { env } from './env';
import { HttpError } from './http';
import { AuthService } from '../modules/auth/auth.service';

const authService = new AuthService();

export function isAdminEmail(email: string) {
  return env.adminEmails.includes(email.trim().toLowerCase());
}

export async function requireAdmin(authorization?: string | null) {
  const user = await authService.requireUser(authorization);
  if (!isAdminEmail(user.email)) {
    throw new HttpError(403, '无后台访问权限');
  }
  return user;
}

export function adminGuard(name: string) {
  return new Elysia({ name }).onBeforeHandle(({ headers }) => requireAdmin(headers.authorization));
}
