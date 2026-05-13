import { z } from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { HttpError, parseOrThrow } from '../../lib/http';
import type { CourseImportService } from './course-import.service';

const querySchema = z.object({
  dryRun: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((value) => value === true || value === 'true'),
  conflictStrategy: z.enum(['overwrite', 'skip']).optional(),
});

export function courseImportController(service: CourseImportService) {
  return new Elysia({ name: 'course-import.controller' })
    .use(adminGuard('course-import.guard'))
    .group('/admin/export/courses', (app) =>
      app.get('/', async ({ headers, query, set }) => {
        const includeSecurePayloads = String((query as Record<string, unknown>)?.includeSecurePayloads ?? 'true') !== 'false';
        const idsRaw = String((query as Record<string, unknown>)?.coursePublicIds || '').trim();
        const coursePublicIds = idsRaw
          ? idsRaw
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean)
          : [];

        const exported = await service.exportCoursesBundle(headers.authorization, {
          coursePublicIds,
          includeSecurePayloads,
        });

        set.headers['content-type'] = 'application/zip';
        set.headers['content-disposition'] = `attachment; filename=\"${exported.fileName}\"`;
        return new Response(exported.buffer);
      }),
    )
    .group('/admin/import/courses', (app) =>
      app
        .post('/', async ({ request, query, headers }) => {
          const options = parseOrThrow(querySchema, query);
          const formData = await request.formData();
          const file = formData.get('file');
          if (!(file instanceof File)) {
            throw new HttpError(400, '请选择导入 zip 文件');
          }
          return service.createImportTask(headers.authorization, file, options);
        })
        .get('/:taskId', ({ headers, params }) => {
          const taskId = String(params.taskId || '').trim();
          if (!taskId) throw new HttpError(400, '任务标识不能为空');
          return service.getImportTask(headers.authorization, taskId);
        }),
    );
}
