import { Elysia } from 'elysia';
import { env } from './env';
import { HttpError } from './http';
import { AuthService } from '../modules/auth/auth.service';
import { decryptPhone } from './auth';

const authService = new AuthService();

export function isAdminPhone(phone: string) {
  return env.adminPhones.includes(phone.trim());
}

export async function requireAdmin(authorization?: string | null) {
  const user = await authService.requireUser(authorization);
  const phone = decryptPhone(user.phoneEncrypted) || '';
  if (!isAdminPhone(phone)) {
    throw new HttpError(403, '无后台访问权限');
  }
  return user;
}

export function adminGuard(name: string) {
  return new Elysia({ name }).onBeforeHandle(({ headers }) => requireAdmin(headers.authorization));
}
