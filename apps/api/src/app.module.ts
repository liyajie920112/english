import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { CoursesModule } from './courses/courses.module';
import { ChaptersModule } from './chapters/chapters.module';
import { SentencesModule } from './sentences/sentences.module';
import { TtsModule } from './tts/tts.module';
import { CourseCategoriesModule } from './course-categories/course-categories.module';
import { AiModule } from './ai/ai.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    UsersModule,
    CoursesModule,
    ChaptersModule,
    SentencesModule,
    TtsModule,
    CourseCategoriesModule,
    AiModule,
  ],
})
export class AppModule {}
