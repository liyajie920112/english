import {
  createDailyQuoteSchema,
  dailyQuoteListQuerySchema,
  idParamSchema,
  updateDailyQuoteSchema,
  type CreateDailyQuoteInput,
  type DailyQuoteListQuery,
  type IdParam,
  type UpdateDailyQuoteInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { DailyQuotesService } from './daily-quotes.service';

export function dailyQuotesController(service: DailyQuotesService) {
  const authService = new AuthService();
  return new Elysia({ name: 'daily-quotes.controller' })
    .group('/daily-quote', (app) =>
      app.get('/today', async ({ headers }) => {
        await authService.requireUser(headers.authorization);
        return service.findTodayWithAutoGenerate();
      }),
    )
    .use(adminGuard('daily-quotes.guard'))
    .group('/admin/daily-quotes', (app) =>
      app
        .get('/', ({ query }) => service.findAll(parseOrThrow<DailyQuoteListQuery>(dailyQuoteListQuerySchema, query)))
        .post('/', ({ body }) => service.create(parseOrThrow<CreateDailyQuoteInput>(createDailyQuoteSchema, body)))
        .post('/bootstrap', () => service.bootstrapTodayAndTomorrow())
        .patch('/:id', ({ params, body }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.update(id, parseOrThrow<UpdateDailyQuoteInput>(updateDailyQuoteSchema, body));
        }),
    );
}
