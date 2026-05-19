import { cors } from '@elysiajs/cors';
import { node } from '@elysiajs/node';
import { Elysia } from 'elysia';
import { randomUUID } from 'node:crypto';
import './lib/env';
import { env } from './lib/env';
import { createApiFailure, createApiSuccess, isApiResponse, mapError } from './lib/http';
import { prisma } from './lib/prisma';
import { captureApiException, initApiSentry } from './lib/sentry';
import { aiModule } from './modules/ai/ai.module';
import { adminAuthModule } from './modules/admin-auth/admin-auth.module';
import { authModule } from './modules/auth/auth.module';
import { chapterProgressModule } from './modules/chapter-progress/chapter-progress.module';
import { chaptersModule } from './modules/chapters/chapters.module';
import { courseCategoriesModule } from './modules/course-categories/course-categories.module';
import { coursesModule } from './modules/courses/courses.module';
import { sentencesModule } from './modules/sentences/sentences.module';
import { learnedCoursesModule } from './modules/learned-courses/learned-courses.module';
import { reviewBookModule } from './modules/review-book/review-book.module';
import { courseRequestsModule } from './modules/course-requests/course-requests.module';
import { sentenceFeedbackModule } from './modules/sentence-feedback/sentence-feedback.module';
import { storageModule } from './modules/storage/storage.module';
import { ttsModule } from './modules/tts/tts.module';
import { usersModule } from './modules/users/users.module';
import { dailyQuotesModule } from './modules/daily-quotes/daily-quotes.module';
import { chapterSecureModule } from './modules/chapter-secure/chapter-secure.module';
import { courseImportModule } from './modules/course-import/course-import.module';
import { legalDocumentsModule } from './modules/legal-documents/legal-documents.module';

const app = new Elysia({ adapter: node() })
  .use(cors())
  .onRequest(({ set }) => {
    set.headers['x-request-id'] = randomUUID();
  })
  .onAfterHandle((context) => {
    const { path, response, set } = context as typeof context & { path?: string; response: unknown };
    if (path === '/' || response instanceof Response || isApiResponse(response)) return response;
    return createApiSuccess(response, resolveRequestId(set.headers));
  })
  .onError((context) => {
    const { error, set } = context;
    const mapped = mapError(error);
    captureApiException(error, {
      status: mapped.status,
      path: (context as { path?: string }).path,
      method: (context as { request?: Request }).request?.method,
    });
    set.status = 200;
    return createApiFailure(mapped.status, mapped.body.message, resolveRequestId(set.headers), mapped.body.details);
  })
  .get('/', () => ({ name: 'api-elysia', status: 'ok' }))
  .use(adminAuthModule())
  .use(usersModule())
  .use(authModule())
  .use(chapterProgressModule())
  .use(coursesModule())
  .use(chaptersModule())
  .use(sentencesModule())
  .use(learnedCoursesModule())
  .use(reviewBookModule())
  .use(courseRequestsModule())
  .use(sentenceFeedbackModule())
  .use(courseCategoriesModule())
  .use(dailyQuotesModule())
  .use(chapterSecureModule())
  .use(courseImportModule())
  .use(legalDocumentsModule())
  .use(ttsModule())
  .use(storageModule())
  .use(aiModule());

function resolveRequestId(headers: Record<string, unknown>) {
  const value = headers['x-request-id'];
  return typeof value === 'string' && value.trim() ? value : randomUUID();
}

initApiSentry();

await prisma.$connect();

app.listen(env.port, () => {
  console.log(`Elysia API running at http://localhost:${env.port}`);
});
