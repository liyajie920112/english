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

      if (!(file instanceof File)) {
        throw new HttpError(400, '请选择要上传的文件');
      }

      if (folder !== null && typeof folder !== 'string') {
        throw new HttpError(400, '上传目录格式不正确');
      }

      return service.uploadFile(file, typeof folder === 'string' ? folder : 'misc');
    }),
  );
}
