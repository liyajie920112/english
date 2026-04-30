import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { HttpError } from '../../lib/http';
import type { StorageService } from './storage.service';

export function storageController(service: StorageService) {
  return new Elysia({ name: 'storage.controller' }).use(adminGuard('storage.guard')).group('/storage', (app) =>
    app.post('/upload', async ({ request }) => {
      const formData = await request.formData();
      const file = formData.get('file');
      const folder = formData.get('folder');
      const coursePublicId = formData.get('coursePublicId');

      if (!(file instanceof File)) {
        throw new HttpError(400, '请选择要上传的文件');
      }

      if (folder !== null && typeof folder !== 'string') {
        throw new HttpError(400, '上传目录格式不正确');
      }

      if (coursePublicId !== null && typeof coursePublicId !== 'string') {
        throw new HttpError(400, '课程标识格式不正确');
      }

      if (folder === 'course-covers') {
        if (!coursePublicId) {
          throw new HttpError(400, '上传课程封面需要先保存课程');
        }

        return service.uploadCourseCover(file, coursePublicId);
      }

      return service.uploadFile(file, typeof folder === 'string' ? folder : 'misc');
    }),
  );
}
