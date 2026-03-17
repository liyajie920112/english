import { Elysia } from 'elysia';
import { AuthService } from '../auth/auth.service';
import { adminAuthController } from './admin-auth.controller';

export function adminAuthModule() {
  const authService = new AuthService();
  return new Elysia({ name: 'admin-auth.module' }).use(adminAuthController(authService));
}
