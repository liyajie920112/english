import AdmZip from 'adm-zip';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { requireAdmin } from '../../lib/admin-auth';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export type ImportConflictStrategy = 'overwrite' | 'skip';

type ImportFailedItem = {
  scope: string;
  publicId?: string;
  message: string;
};

type ImportManifest = {
  version: string;
  exportedAt: string;
  source?: string;
  counts?: {
    courses?: number;
    chapters?: number;
    sentences?: number;
    securePayloads?: number;
  };
  hash?: string;
};

type BundleSentence = {
  publicId: string;
  englishText: string;
  chineseText?: string | null;
  audioUrl?: string | null;
  analysis?: string | null;
  wordMeta?: unknown;
  learningUnits?: unknown;
  grammarUnits?: unknown;
  teachingNotes?: unknown;
  order?: number;
};

type BundleSecurePayload = {
  version: number;
  cosKey: string;
  iv: string;
  aad: string;
  wrappedDek: string;
  contentHash: string;
  payloadSize: number;
  status?: string;
};

type BundleChapter = {
  publicId: string;
  title: string;
  description?: string | null;
  order?: number;
  sentences?: BundleSentence[];
  securePayloads?: BundleSecurePayload[];
};

type BundleCourse = {
  publicId: string;
  title: string;
  description?: string | null;
  coverKey?: string | null;
  categoryPublicId?: string | null;
  chapters?: BundleChapter[];
};

type CourseImportBundle = {
  manifest: ImportManifest;
  courses: BundleCourse[];
  securePayloads?: Array<BundleSecurePayload & { chapterPublicId: string }>;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function asString(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown) {
  return typeof value === 'string' ? value : null;
}

function asNumber(value: unknown, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function assertPublicId(prefix: string, value: string, fieldName: string) {
  if (!value || !value.startsWith(`${prefix}_`)) {
    throw new HttpError(400, `${fieldName} 格式不正确`);
  }
}

function parseJsonEntry(zip: AdmZip, entryName: string) {
  const entry = zip.getEntry(entryName);
  if (!entry) return null;
  return JSON.parse(entry.getData().toString('utf8')) as unknown;
}

function buildBundleFromZip(buffer: Buffer): CourseImportBundle {
  const zip = new AdmZip(buffer);
  const manifestRaw = parseJsonEntry(zip, 'manifest.json');
  if (!isObject(manifestRaw)) throw new HttpError(400, '导入包缺少 manifest.json');

  const manifest: ImportManifest = {
    version: asString(manifestRaw.version),
    exportedAt: asString(manifestRaw.exportedAt),
    source: asString(manifestRaw.source),
    counts: isObject(manifestRaw.counts)
      ? {
          courses: asNumber(manifestRaw.counts.courses),
          chapters: asNumber(manifestRaw.counts.chapters),
          sentences: asNumber(manifestRaw.counts.sentences),
          securePayloads: asNumber(manifestRaw.counts.securePayloads),
        }
      : undefined,
    hash: asString(manifestRaw.hash),
  };

  if (!manifest.version || !manifest.exportedAt) {
    throw new HttpError(400, 'manifest.json 字段不完整');
  }

  const courseEntries = zip
    .getEntries()
    .filter((entry) => !entry.isDirectory && /^courses\/.*\.json$/i.test(entry.entryName))
    .sort((a, b) => a.entryName.localeCompare(b.entryName));

  const courses: BundleCourse[] = [];

  if (courseEntries.length > 0) {
    for (const entry of courseEntries) {
      const raw = JSON.parse(entry.getData().toString('utf8')) as unknown;
      if (!isObject(raw)) throw new HttpError(400, `${entry.entryName} 结构不正确`);
      courses.push(raw as unknown as BundleCourse);
    }
  } else {
    const flatCoursesRaw = parseJsonEntry(zip, 'courses.json');
    if (!Array.isArray(flatCoursesRaw)) throw new HttpError(400, '导入包缺少 courses/*.json 或 courses.json');
    courses.push(...(flatCoursesRaw as BundleCourse[]));
  }

  const securePayloadsRaw = parseJsonEntry(zip, 'secure-payloads.json');
  const securePayloads = Array.isArray(securePayloadsRaw)
    ? (securePayloadsRaw as Array<BundleSecurePayload & { chapterPublicId: string }>)
    : undefined;

  return { manifest, courses, securePayloads };
}

function normalizeBundle(bundle: CourseImportBundle): CourseImportBundle {
  const normalizedCourses = bundle.courses.map((course) => ({
    publicId: asString(course.publicId),
    title: asString(course.title),
    description: asNullableString(course.description),
    coverKey: asNullableString(course.coverKey),
    categoryPublicId: asNullableString(course.categoryPublicId),
    chapters: asArray<BundleChapter>(course.chapters).map((chapter) => ({
      publicId: asString(chapter.publicId),
      title: asString(chapter.title),
      description: asNullableString(chapter.description),
      order: asNumber(chapter.order),
      sentences: asArray<BundleSentence>(chapter.sentences).map((sentence) => ({
        publicId: asString(sentence.publicId),
        englishText: asString(sentence.englishText),
        chineseText: asNullableString(sentence.chineseText),
        audioUrl: asNullableString(sentence.audioUrl),
        analysis: asNullableString(sentence.analysis),
        wordMeta: sentence.wordMeta,
        learningUnits: sentence.learningUnits,
        grammarUnits: sentence.grammarUnits,
        teachingNotes: sentence.teachingNotes,
        order: asNumber(sentence.order),
      })),
      securePayloads: asArray<BundleSecurePayload>(chapter.securePayloads).map((payload) => ({
        version: asNumber(payload.version),
        cosKey: asString(payload.cosKey),
        iv: asString(payload.iv),
        aad: asString(payload.aad),
        wrappedDek: asString(payload.wrappedDek),
        contentHash: asString(payload.contentHash),
        payloadSize: asNumber(payload.payloadSize),
        status: asString(payload.status || 'active'),
      })),
    })),
  }));

  return {
    ...bundle,
    courses: normalizedCourses,
    securePayloads: asArray(bundle.securePayloads).map((item) => ({
      chapterPublicId: asString((item as { chapterPublicId?: unknown }).chapterPublicId),
      version: asNumber((item as { version?: unknown }).version),
      cosKey: asString((item as { cosKey?: unknown }).cosKey),
      iv: asString((item as { iv?: unknown }).iv),
      aad: asString((item as { aad?: unknown }).aad),
      wrappedDek: asString((item as { wrappedDek?: unknown }).wrappedDek),
      contentHash: asString((item as { contentHash?: unknown }).contentHash),
      payloadSize: asNumber((item as { payloadSize?: unknown }).payloadSize),
      status: asString((item as { status?: unknown }).status || 'active'),
    })),
  };
}

export class CourseImportService {
  async createImportTask(
    authorization: string | undefined,
    file: File,
    options: { dryRun?: boolean; conflictStrategy?: ImportConflictStrategy },
  ) {
    const admin = await requireAdmin(authorization);
    if (!file.name.toLowerCase().endsWith('.zip')) {
      throw new HttpError(400, '仅支持 zip 导入包');
    }

    const taskId = randomUUID();
    const conflictStrategy: ImportConflictStrategy = options.conflictStrategy === 'skip' ? 'skip' : 'overwrite';
    const dryRun = Boolean(options.dryRun);

    await prisma.courseImportTask.create({
      data: {
        taskId,
        status: 'pending',
        fileName: file.name,
        dryRun,
        conflictStrategy,
        operatorId: admin.id,
      },
    });

    const fileBuffer = Buffer.from(await file.arrayBuffer());
    void this.runImportTask(taskId, fileBuffer, { dryRun, conflictStrategy });

    return { taskId, status: 'pending' as const };
  }

  async getImportTask(authorization: string | undefined, taskId: string) {
    await requireAdmin(authorization);
    const row = await prisma.courseImportTask.findUnique({ where: { taskId } });
    if (!row) throw new HttpError(404, '导入任务不存在');

    return {
      taskId: row.taskId,
      status: row.status,
      fileName: row.fileName,
      dryRun: row.dryRun,
      conflictStrategy: row.conflictStrategy,
      totalCourses: row.totalCourses,
      totalChapters: row.totalChapters,
      totalSentences: row.totalSentences,
      totalSecurePayloads: row.totalSecurePayloads,
      successCount: row.successCount,
      skippedCount: row.skippedCount,
      failedCount: row.failedCount,
      summary: row.summary,
      failedItems: row.failedItems,
      startedAt: row.startedAt?.toISOString() || null,
      finishedAt: row.finishedAt?.toISOString() || null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async exportCoursesBundle(
    authorization: string | undefined,
    options?: { coursePublicIds?: string[]; includeSecurePayloads?: boolean },
  ) {
    await requireAdmin(authorization);

    const includeSecurePayloads = options?.includeSecurePayloads !== false;
    const normalizedIds = Array.from(
      new Set(
        (options?.coursePublicIds || [])
          .map((item) => String(item || '').trim())
          .filter(Boolean),
      ),
    );

    const courses = await prisma.course.findMany({
      where: {
        deletedAt: null,
        publicId: { not: null, ...(normalizedIds.length ? { in: normalizedIds } : {}) },
      },
      orderBy: [{ id: 'asc' }],
      include: {
        chapters: {
          where: { deletedAt: null, publicId: { not: null } },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            sentences: {
              where: { deletedAt: null, publicId: { not: null } },
              orderBy: [{ order: 'asc' }, { id: 'asc' }],
            },
            securePayloads: {
              orderBy: [{ version: 'asc' }],
            },
          },
        },
      },
    });

    if (!courses.length) {
      throw new HttpError(404, '没有可导出的课程数据');
    }

    const zip = new AdmZip();
    let totalChapters = 0;
    let totalSentences = 0;
    let totalSecurePayloads = 0;
    const securePayloadsFlat: Array<BundleSecurePayload & { chapterPublicId: string }> = [];

    for (const course of courses) {
      const coursePayload: BundleCourse = {
        publicId: String(course.publicId || ''),
        title: course.title,
        description: course.description,
        coverKey: course.coverKey,
        categoryPublicId: null,
        chapters: course.chapters.map((chapter) => {
          totalChapters += 1;
          totalSentences += chapter.sentences.length;
          totalSecurePayloads += includeSecurePayloads ? chapter.securePayloads.length : 0;

          const securePayloads = includeSecurePayloads
            ? chapter.securePayloads.map((payload) => {
                const normalized = {
                  version: payload.version,
                  cosKey: payload.cosKey,
                  iv: payload.iv,
                  aad: payload.aad,
                  wrappedDek: payload.wrappedDek,
                  contentHash: payload.contentHash,
                  payloadSize: payload.payloadSize,
                  status: payload.status,
                };
                securePayloadsFlat.push({
                  chapterPublicId: String(chapter.publicId || ''),
                  ...normalized,
                });
                return normalized;
              })
            : [];

          return {
            publicId: String(chapter.publicId || ''),
            title: chapter.title,
            description: chapter.description,
            order: chapter.order,
            sentences: chapter.sentences.map((sentence) => ({
              publicId: String(sentence.publicId || ''),
              englishText: sentence.englishText,
              chineseText: sentence.chineseText,
              audioUrl: sentence.audioUrl,
              analysis: sentence.analysis,
              wordMeta: sentence.wordMeta as unknown,
              learningUnits: sentence.learningUnits as unknown,
              grammarUnits: sentence.grammarUnits as unknown,
              teachingNotes: sentence.teachingNotes as unknown,
              order: sentence.order,
            })),
            securePayloads,
          };
        }),
      };

      zip.addFile(
        `courses/${coursePayload.publicId}.json`,
        Buffer.from(JSON.stringify(coursePayload, null, 2), 'utf8'),
      );
    }

    const manifest = {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      source: 'admin-export',
      counts: {
        courses: courses.length,
        chapters: totalChapters,
        sentences: totalSentences,
        securePayloads: totalSecurePayloads,
      },
    };

    zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));
    if (includeSecurePayloads) {
      zip.addFile('secure-payloads.json', Buffer.from(JSON.stringify(securePayloadsFlat, null, 2), 'utf8'));
    }

    return {
      fileName: `course-export-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.zip`,
      buffer: zip.toBuffer(),
      manifest,
    };
  }

  private async runImportTask(taskId: string, buffer: Buffer, options: { dryRun: boolean; conflictStrategy: ImportConflictStrategy }) {
    const failedItems: ImportFailedItem[] = [];
    let successCount = 0;
    let skippedCount = 0;

    try {
      await prisma.courseImportTask.update({
        where: { taskId },
        data: { status: 'running', startedAt: new Date() },
      });

      const parsed = normalizeBundle(buildBundleFromZip(buffer));
      this.validateBundle(parsed);

      const totals = this.calculateTotals(parsed);
      await prisma.courseImportTask.update({
        where: { taskId },
        data: {
          totalCourses: totals.totalCourses,
          totalChapters: totals.totalChapters,
          totalSentences: totals.totalSentences,
          totalSecurePayloads: totals.totalSecurePayloads,
          summary: {
            manifest: parsed.manifest,
            totals,
          } as Prisma.InputJsonValue,
        },
      });

      if (!options.dryRun) {
        for (const course of parsed.courses) {
          try {
            const result = await this.importCourse(course, options.conflictStrategy);
            successCount += result.success;
            skippedCount += result.skipped;
            failedItems.push(...result.failedItems);
          } catch (error) {
            failedItems.push({
              scope: 'course',
              publicId: course.publicId,
              message: error instanceof Error ? error.message : '课程导入失败',
            });
          }
        }

        if (parsed.securePayloads?.length) {
          for (const payload of parsed.securePayloads) {
            try {
              const result = await this.importSecurePayloadByPublicId(payload, options.conflictStrategy);
              successCount += result.success;
              skippedCount += result.skipped;
              if (result.failed) failedItems.push(result.failed);
            } catch (error) {
              failedItems.push({
                scope: 'securePayload',
                publicId: payload.chapterPublicId,
                message: error instanceof Error ? error.message : '章节密文元数据导入失败',
              });
            }
          }
        }
      }

      const failedCount = failedItems.length;
      const status = failedCount === 0 ? 'succeeded' : successCount > 0 || skippedCount > 0 ? 'partial' : 'failed';

      await prisma.courseImportTask.update({
        where: { taskId },
        data: {
          status,
          successCount,
          skippedCount,
          failedCount,
          failedItems: failedItems as unknown as Prisma.InputJsonValue,
          finishedAt: new Date(),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '导入任务执行失败';
      failedItems.push({ scope: 'task', message });
      await prisma.courseImportTask.update({
        where: { taskId },
        data: {
          status: 'failed',
          failedCount: failedItems.length,
          failedItems: failedItems as unknown as Prisma.InputJsonValue,
          finishedAt: new Date(),
        },
      });
    }
  }

  private validateBundle(bundle: CourseImportBundle) {
    if (!bundle.courses.length) {
      throw new HttpError(400, '导入包中没有课程数据');
    }

    for (const course of bundle.courses) {
      assertPublicId('crs', course.publicId, '课程 publicId');
      if (!course.title.trim()) throw new HttpError(400, `课程 ${course.publicId} 缺少 title`);
      for (const chapter of course.chapters || []) {
        assertPublicId('chp', chapter.publicId, '章节 publicId');
        if (!chapter.title.trim()) throw new HttpError(400, `章节 ${chapter.publicId} 缺少 title`);
        for (const sentence of chapter.sentences || []) {
          assertPublicId('sen', sentence.publicId, '句子 publicId');
          if (!sentence.englishText.trim()) {
            throw new HttpError(400, `句子 ${sentence.publicId} 缺少 englishText`);
          }
        }
      }
    }
  }

  private calculateTotals(bundle: CourseImportBundle) {
    let totalChapters = 0;
    let totalSentences = 0;
    let totalSecurePayloads = 0;
    for (const course of bundle.courses) {
      totalChapters += course.chapters?.length || 0;
      for (const chapter of course.chapters || []) {
        totalSentences += chapter.sentences?.length || 0;
        totalSecurePayloads += chapter.securePayloads?.length || 0;
      }
    }
    totalSecurePayloads += bundle.securePayloads?.length || 0;

    return {
      totalCourses: bundle.courses.length,
      totalChapters,
      totalSentences,
      totalSecurePayloads,
    };
  }

  private async importCourse(course: BundleCourse, strategy: ImportConflictStrategy) {
    const failedItems: ImportFailedItem[] = [];
    let success = 0;
    let skipped = 0;

    const existingCourse = await prisma.course.findUnique({ where: { publicId: course.publicId } });
    if (existingCourse && strategy === 'skip') {
      skipped += 1;
      return { success, skipped, failedItems };
    }

    let categoryId: number | null = null;
    if (course.categoryPublicId) {
      const category = await prisma.courseCategory.findUnique({ where: { publicId: course.categoryPublicId } });
      if (!category) {
        failedItems.push({
          scope: 'course-category',
          publicId: course.publicId,
          message: `课程分类不存在: ${course.categoryPublicId}`,
        });
      } else {
        categoryId = category.id;
      }
    }

    const dbCourse = await prisma.course.upsert({
      where: { publicId: course.publicId },
      create: {
        publicId: course.publicId,
        title: course.title,
        description: course.description,
        coverKey: course.coverKey,
        categoryId,
      },
      update: {
        title: course.title,
        description: course.description,
        coverKey: course.coverKey,
        categoryId,
        deletedAt: null,
      },
    });
    success += 1;

    for (const chapter of course.chapters || []) {
      try {
        const chapterResult = await this.importChapter(chapter, dbCourse.id, strategy);
        success += chapterResult.success;
        skipped += chapterResult.skipped;
        failedItems.push(...chapterResult.failedItems);
      } catch (error) {
        failedItems.push({
          scope: 'chapter',
          publicId: chapter.publicId,
          message: error instanceof Error ? error.message : '章节导入失败',
        });
      }
    }

    return { success, skipped, failedItems };
  }

  private async importChapter(chapter: BundleChapter, courseId: number, strategy: ImportConflictStrategy) {
    const failedItems: ImportFailedItem[] = [];
    let success = 0;
    let skipped = 0;

    const existingChapter = await prisma.chapter.findUnique({ where: { publicId: chapter.publicId } });
    if (existingChapter && strategy === 'skip') {
      skipped += 1;
      return { success, skipped, failedItems };
    }

    const dbChapter = await prisma.chapter.upsert({
      where: { publicId: chapter.publicId },
      create: {
        publicId: chapter.publicId,
        title: chapter.title,
        description: chapter.description,
        order: chapter.order ?? 0,
        courseId,
      },
      update: {
        title: chapter.title,
        description: chapter.description,
        order: chapter.order ?? 0,
        courseId,
        deletedAt: null,
      },
    });
    success += 1;

    for (const sentence of chapter.sentences || []) {
      try {
        const sentenceResult = await this.importSentence(sentence, dbChapter.id, strategy);
        success += sentenceResult.success;
        skipped += sentenceResult.skipped;
      } catch (error) {
        failedItems.push({
          scope: 'sentence',
          publicId: sentence.publicId,
          message: error instanceof Error ? error.message : '句子导入失败',
        });
      }
    }

    for (const payload of chapter.securePayloads || []) {
      try {
        const payloadResult = await this.importSecurePayload(payload, dbChapter.id, strategy);
        success += payloadResult.success;
        skipped += payloadResult.skipped;
      } catch (error) {
        failedItems.push({
          scope: 'securePayload',
          publicId: chapter.publicId,
          message: error instanceof Error ? error.message : '章节密文元数据导入失败',
        });
      }
    }

    return { success, skipped, failedItems };
  }

  private async importSentence(sentence: BundleSentence, chapterId: number, strategy: ImportConflictStrategy) {
    const existing = await prisma.sentence.findUnique({ where: { publicId: sentence.publicId } });
    if (existing && strategy === 'skip') return { success: 0, skipped: 1 };

    await prisma.sentence.upsert({
      where: { publicId: sentence.publicId },
      create: {
        publicId: sentence.publicId,
        chapterId,
        englishText: sentence.englishText,
        chineseText: sentence.chineseText,
        audioUrl: sentence.audioUrl,
        analysis: sentence.analysis,
        wordMeta: sentence.wordMeta as Prisma.InputJsonValue,
        learningUnits: sentence.learningUnits as Prisma.InputJsonValue,
        grammarUnits: sentence.grammarUnits as Prisma.InputJsonValue,
        teachingNotes: sentence.teachingNotes as Prisma.InputJsonValue,
        order: sentence.order ?? 0,
      },
      update: {
        chapterId,
        englishText: sentence.englishText,
        chineseText: sentence.chineseText,
        audioUrl: sentence.audioUrl,
        analysis: sentence.analysis,
        wordMeta: sentence.wordMeta as Prisma.InputJsonValue,
        learningUnits: sentence.learningUnits as Prisma.InputJsonValue,
        grammarUnits: sentence.grammarUnits as Prisma.InputJsonValue,
        teachingNotes: sentence.teachingNotes as Prisma.InputJsonValue,
        order: sentence.order ?? 0,
        deletedAt: null,
      },
    });
    return { success: 1, skipped: 0 };
  }

  private async importSecurePayload(payload: BundleSecurePayload, chapterId: number, strategy: ImportConflictStrategy) {
    const existing = await prisma.chapterSecurePayload.findFirst({
      where: { chapterId, version: payload.version },
      select: { id: true },
    });

    if (existing && strategy === 'skip') return { success: 0, skipped: 1 };

    await prisma.chapterSecurePayload.upsert({
      where: {
        chapterId_version: {
          chapterId,
          version: payload.version,
        },
      },
      create: {
        chapterId,
        version: payload.version,
        cosKey: payload.cosKey,
        iv: payload.iv,
        aad: payload.aad,
        wrappedDek: payload.wrappedDek,
        contentHash: payload.contentHash,
        payloadSize: payload.payloadSize,
        status: payload.status || 'active',
      },
      update: {
        cosKey: payload.cosKey,
        iv: payload.iv,
        aad: payload.aad,
        wrappedDek: payload.wrappedDek,
        contentHash: payload.contentHash,
        payloadSize: payload.payloadSize,
        status: payload.status || 'active',
      },
    });
    return { success: 1, skipped: 0 };
  }

  private async importSecurePayloadByPublicId(
    payload: BundleSecurePayload & { chapterPublicId: string },
    strategy: ImportConflictStrategy,
  ) {
    const chapter = await prisma.chapter.findUnique({ where: { publicId: payload.chapterPublicId } });
    if (!chapter) {
      return {
        success: 0,
        skipped: 0,
        failed: {
          scope: 'securePayload',
          publicId: payload.chapterPublicId,
          message: '章节不存在，无法写入密文元数据',
        } as ImportFailedItem,
      };
    }

    const result = await this.importSecurePayload(payload, chapter.id, strategy);
    return { ...result, failed: undefined };
  }
}
