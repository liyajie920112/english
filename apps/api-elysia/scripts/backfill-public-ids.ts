import { prisma } from '../src/lib/prisma';
import {
  createUniqueChapterPublicId,
  createUniqueCoursePublicId,
  createUniqueSentencePublicId,
} from '../src/lib/public-id';

async function backfill() {
  const courses = await prisma.course.findMany({ where: { publicId: null }, select: { id: true } });
  for (const course of courses) {
    await prisma.course.update({ where: { id: course.id }, data: { publicId: await createUniqueCoursePublicId() } });
  }

  const chapters = await prisma.chapter.findMany({ where: { publicId: null }, select: { id: true } });
  for (const chapter of chapters) {
    await prisma.chapter.update({ where: { id: chapter.id }, data: { publicId: await createUniqueChapterPublicId() } });
  }

  const sentences = await prisma.sentence.findMany({ where: { publicId: null }, select: { id: true } });
  for (const sentence of sentences) {
    await prisma.sentence.update({ where: { id: sentence.id }, data: { publicId: await createUniqueSentencePublicId() } });
  }

  console.log(`Backfilled publicId: courses=${courses.length}, chapters=${chapters.length}, sentences=${sentences.length}`);
}

backfill()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
