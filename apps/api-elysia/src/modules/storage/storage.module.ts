import { Elysia } from 'elysia';
import { storageController } from './storage.controller';
import { StorageService } from './storage.service';

export function storageModule() {
  const service = new StorageService();
  return new Elysia({ name: 'storage.module' }).use(storageController(service));
}
