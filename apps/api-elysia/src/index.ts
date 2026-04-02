import { cors } from '@elysiajs/cors';
import { node } from '@elysiajs/node';
import { Elysia } from 'elysia';
import './lib/env';
import { env } from './lib/env';
import { mapError } from './lib/http';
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
import { storageModule } from './modules/storage/storage.module';
import { ttsModule } from './modules/tts/tts.module';
import { usersModule } from './modules/users/users.module';

const app = new Elysia({ adapter: node() })
  .use(cors())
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
  .use(courseCategoriesModule())
  .use(ttsModule())
  .use(storageModule())
  .use(aiModule())
  .onError((context) => {
    const { error, set } = context;
    const mapped = mapError(error);
    captureApiException(error, {
      status: mapped.status,
      path: (context as { path?: string }).path,
      method: (context as { request?: Request }).request?.method,
    });
    set.status = mapped.status;
    return mapped.body;
  });

initApiSentry();

await prisma.$connect();

app.listen(env.port, () => {
  console.log(`Elysia API running at http://localhost:${env.port}`);
});
