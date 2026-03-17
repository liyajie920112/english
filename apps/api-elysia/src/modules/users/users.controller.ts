import {
  createUserSchema,
  idParamSchema,
  updateUserSchema,
  type CreateUserInput,
  type IdParam,
  type UpdateUserInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import type { UsersService } from './users.service';

export function usersController(service: UsersService) {
  return new Elysia({ name: 'users.controller' }).use(adminGuard('users.guard')).group('/users', (app) =>
    app
      .post('/', ({ body }) => service.create(parseOrThrow<CreateUserInput>(createUserSchema, body)))
      .get('/', () => service.findAll())
      .get('/:id', ({ params }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.findOne(id);
      })
      .patch('/:id', ({ params, body }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.update(id, parseOrThrow<UpdateUserInput>(updateUserSchema, body));
      })
      .delete('/:id', ({ params }) => {
        const { id } = parseOrThrow<IdParam>(idParamSchema, params);
        return service.remove(id);
      }),
  );
}
