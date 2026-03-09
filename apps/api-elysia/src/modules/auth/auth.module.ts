import { Elysia } from 'elysia';
import { authController } from './auth.controller';
import { AuthService } from './auth.service';

export function authModule() {
  const service = new AuthService();
  return new Elysia({ name: 'auth.module' }).use(authController(service));
}
