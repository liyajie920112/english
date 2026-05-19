import {
  createLegalDocumentSchema,
  idParamSchema,
  legalConsentSchema,
  legalDocTypeSchema,
  legalListQuerySchema,
  updateLegalDocumentSchema,
  type CreateLegalDocumentInput,
  type IdParam,
  type LegalConsentInput,
  type LegalDocTypeInput,
  type LegalListQuery,
  type UpdateLegalDocumentInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import { AuthService } from '../auth/auth.service';
import type { LegalDocumentsService } from './legal-documents.service';

export function legalDocumentsController(service: LegalDocumentsService) {
  const authService = new AuthService();

  return new Elysia({ name: 'legal-documents.controller' })
    .group('/legal', (app) =>
      app
        .get('/current', () => service.getCurrent())
        .get('/:docType', ({ params }) => {
          const docType = parseOrThrow<LegalDocTypeInput>(legalDocTypeSchema, params.docType);
          return service.getPublicContent(docType);
        }),
    )
    .group('/auth/legal', (app) =>
      app
        .get('/status', async ({ headers }) => {
          const user = await authService.requireUser(headers.authorization);
          return service.getUserLegalStatus(user.id);
        })
        .post('/consent', async ({ headers, body }) => {
          const user = await authService.requireUser(headers.authorization);
          return service.consent(user.id, parseOrThrow<LegalConsentInput>(legalConsentSchema, body), {
            'x-forwarded-for': headers['x-forwarded-for'],
            'x-real-ip': headers['x-real-ip'],
            'user-agent': headers['user-agent'],
          });
        }),
    )
    .use(adminGuard('legal-documents.guard'))
    .group('/admin/legal-documents', (app) =>
      app
        .get('/', ({ query }) => service.listAdmin(parseOrThrow<LegalListQuery>(legalListQuerySchema, query)))
        .post('/', ({ body }) => service.create(parseOrThrow<CreateLegalDocumentInput>(createLegalDocumentSchema, body)))
        .patch('/:id', ({ params, body }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.update(id, parseOrThrow<UpdateLegalDocumentInput>(updateLegalDocumentSchema, body));
        })
        .post('/:id/publish', ({ params }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.publish(id);
        }),
    );
}
