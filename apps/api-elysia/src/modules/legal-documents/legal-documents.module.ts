import { Elysia } from 'elysia';
import { legalDocumentsController } from './legal-documents.controller';
import { LegalDocumentsService } from './legal-documents.service';

export function legalDocumentsModule() {
  const service = new LegalDocumentsService();
  return new Elysia({ name: 'legal-documents.module' }).use(legalDocumentsController(service));
}
