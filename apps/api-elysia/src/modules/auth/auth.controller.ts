import {
  loginSchema,
  registerSchema,
  updateProfileSchema,
  type LoginInput,
  type RegisterInput,
  type UpdateProfileInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import type { AuthService } from './auth.service';

export function authController(service: AuthService) {
  return new Elysia({ name: 'auth.controller' }).group('/auth', (app) =>
    app
      .post('/register', ({ body }) => service.register(parseOrThrow<RegisterInput>(registerSchema, body)))
      .post('/login', ({ body }) => service.login(parseOrThrow<LoginInput>(loginSchema, body)))
      .get('/me', ({ headers }) => service.me(headers.authorization))
      .patch('/me', ({ headers, body }) =>
        service.updateMe(headers.authorization, parseOrThrow<UpdateProfileInput>(updateProfileSchema, body)),
      )
      .post('/logout', ({ headers }) => service.logout(headers.authorization)),
  );
}
