import { loginSchema, type LoginInput } from '@english/schemas';
import { Elysia } from 'elysia';
import { requireAdmin } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';

export function adminAuthController(authService: AuthService) {
  return new Elysia({ name: 'admin-auth.controller' }).group('/admin/auth', (app) =>
    app
      .post('/login', async ({ body }) => {
        const payload = await authService.login(parseOrThrow<LoginInput>(loginSchema, body));

        try {
          await requireAdmin(`Bearer ${payload.token}`);
        } catch (error) {
          await authService.logout(`Bearer ${payload.token}`);
          throw error;
        }

        return payload;
      })
      .get('/me', ({ headers }) => requireAdmin(headers.authorization))
      .post('/logout', ({ headers }) => authService.logout(headers.authorization)),
  );
}
