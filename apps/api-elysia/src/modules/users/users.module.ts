import { Elysia } from 'elysia';
import { usersController } from './users.controller';
import { UsersService } from './users.service';

export function usersModule() {
  const service = new UsersService();
  return new Elysia({ name: 'users.module' }).use(usersController(service));
}
