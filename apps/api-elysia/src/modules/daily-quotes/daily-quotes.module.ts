import { Elysia } from 'elysia';
import { dailyQuotesController } from './daily-quotes.controller';
import { DailyQuotesService } from './daily-quotes.service';

export function dailyQuotesModule() {
  const service = new DailyQuotesService();
  return new Elysia({ name: 'daily-quotes.module' }).use(dailyQuotesController(service));
}

