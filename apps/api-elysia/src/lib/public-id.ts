import { randomBytes } from 'node:crypto';
import { prisma } from './prisma';

export const PUBLIC_ID_PREFIX = {
  course: 'crs',
  category: 'cat',
  chapter: 'chp',
  sentence: 'sen',
} as const;

type PublicIdKind = keyof typeof PUBLIC_ID_PREFIX;

const publicIdPatterns: Record<PublicIdKind, RegExp> = {
  course: /^crs_[A-Za-z0-9_-]{12}$/,
  category: /^cat_[A-Za-z0-9_-]{12}$/,
  chapter: /^chp_[A-Za-z0-9_-]{12}$/,
  sentence: /^sen_[A-Za-z0-9_-]{12}$/,
};

export function createPublicId(kind: PublicIdKind) {
  return `${PUBLIC_ID_PREFIX[kind]}_${randomBytes(9).toString('base64url')}`;
}

export function isPublicId(kind: PublicIdKind, value: unknown): value is string {
  return typeof value === 'string' && publicIdPatterns[kind].test(value);
}

export async function createUniqueCoursePublicId() {
  return createUniquePublicId('course', async (publicId) =>
    Boolean(await prisma.course.findUnique({ where: { publicId }, select: { id: true } })),
  );
}

export async function createUniqueCategoryPublicId() {
  return createUniquePublicId('category', async (publicId) =>
    Boolean(await prisma.courseCategory.findUnique({ where: { publicId }, select: { id: true } })),
  );
}

export async function createUniqueChapterPublicId() {
  return createUniquePublicId('chapter', async (publicId) =>
    Boolean(await prisma.chapter.findUnique({ where: { publicId }, select: { id: true } })),
  );
}

export async function createUniqueSentencePublicId() {
  return createUniquePublicId('sentence', async (publicId) =>
    Boolean(await prisma.sentence.findUnique({ where: { publicId }, select: { id: true } })),
  );
}

async function createUniquePublicId(kind: PublicIdKind, exists: (publicId: string) => Promise<boolean>) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const publicId = createPublicId(kind);
    if (!(await exists(publicId))) return publicId;
  }
  throw new Error(`Failed to create unique ${kind} publicId`);
}
