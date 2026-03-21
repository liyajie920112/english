import {
  courseIdParamSchema,
  idParamSchema,
  type CourseIdParam,
  type IdParam,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { adminGuard } from '../../lib/admin-auth';
import { parseOrThrow } from '../../lib/http';
import type { StudioService } from './studio.service';
import {
  createStudioChapterDraftSchema,
  createStudioCourseDraftSchema,
  createStudioSentenceDraftSchema,
  createStudioStoryDraftSchema,
  studioImportFormatBodySchema,
  studioKnowledgePointsBodySchema,
  studioLanguageInfoBodySchema,
  studioSentenceChunksBodySchema,
  studioStoryBodySchema,
  type CreateStudioChapterDraftInput,
  type CreateStudioCourseDraftInput,
  type CreateStudioSentenceDraftInput,
  type CreateStudioStoryDraftInput,
  type StudioImportFormatBody,
  type StudioKnowledgePointsBody,
  type StudioLanguageInfoBody,
  type StudioSentenceChunksBody,
  type StudioStoryBody,
  type UpdateStudioChapterDraftInput,
  type UpdateStudioCourseDraftInput,
  type UpdateStudioSentenceDraftInput,
  type UpdateStudioStoryDraftInput,
  updateStudioChapterDraftSchema,
  updateStudioCourseDraftSchema,
  updateStudioSentenceDraftSchema,
  updateStudioStoryDraftSchema,
} from './studio.schemas';

export function studioController(service: StudioService) {
  return new Elysia({ name: 'studio.controller' })
    .use(adminGuard('studio.guard'))
    .group('/studio', (app) =>
      app
        .group('/drafts/courses', (courseApp) =>
          courseApp
            .get('/', () => service.listCourseDrafts())
            .post('/', ({ body }) => service.createCourseDraft(parseOrThrow<CreateStudioCourseDraftInput>(createStudioCourseDraftSchema, body)))
            .post('/from-course/:courseId', ({ params }) => {
              const { courseId } = parseOrThrow<CourseIdParam>(courseIdParamSchema, params);
              return service.cloneCourseToDraft(courseId);
            })
            .get('/:id', ({ params }) => {
              const { id } = parseOrThrow<IdParam>(idParamSchema, params);
              return service.findCourseDraftTree(id);
            })
            .patch('/:id', ({ params, body }) => {
              const { id } = parseOrThrow<IdParam>(idParamSchema, params);
              return service.updateCourseDraft(id, parseOrThrow<UpdateStudioCourseDraftInput>(updateStudioCourseDraftSchema, body));
            })
            .delete('/:id', ({ params }) => {
              const { id } = parseOrThrow<IdParam>(idParamSchema, params);
              return service.removeCourseDraft(id);
            }),
        )
        .group('/drafts/chapters', (chapterApp) =>
          chapterApp
            .post('/', ({ body }) => service.createChapterDraft(parseOrThrow<CreateStudioChapterDraftInput>(createStudioChapterDraftSchema, body)))
            .patch('/:id', ({ params, body }) => {
              const { id } = parseOrThrow<IdParam>(idParamSchema, params);
              return service.updateChapterDraft(id, parseOrThrow<UpdateStudioChapterDraftInput>(updateStudioChapterDraftSchema, body));
            })
            .delete('/:id', ({ params }) => {
              const { id } = parseOrThrow<IdParam>(idParamSchema, params);
              return service.removeChapterDraft(id);
            }),
        )
        .group('/drafts/sentences', (sentenceApp) =>
          sentenceApp
            .post('/', ({ body }) => service.createSentenceDraft(parseOrThrow<CreateStudioSentenceDraftInput>(createStudioSentenceDraftSchema, body)))
            .patch('/:id', ({ params, body }) => {
              const { id } = parseOrThrow<IdParam>(idParamSchema, params);
              return service.updateSentenceDraft(id, parseOrThrow<UpdateStudioSentenceDraftInput>(updateStudioSentenceDraftSchema, body));
            })
            .delete('/:id', ({ params }) => {
              const { id } = parseOrThrow<IdParam>(idParamSchema, params);
              return service.removeSentenceDraft(id);
            }),
        )
        .group('/drafts/stories', (storyApp) =>
          storyApp
            .post('/', ({ body }) => service.createStoryDraft(parseOrThrow<CreateStudioStoryDraftInput>(createStudioStoryDraftSchema, body)))
            .patch('/:id', ({ params, body }) => {
              const { id } = parseOrThrow<IdParam>(idParamSchema, params);
              return service.updateStoryDraft(id, parseOrThrow<UpdateStudioStoryDraftInput>(updateStudioStoryDraftSchema, body));
            })
            .delete('/:id', ({ params }) => {
              const { id } = parseOrThrow<IdParam>(idParamSchema, params);
              return service.removeStoryDraft(id);
            }),
        )
        .get('/publish/:id/preview', ({ params }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.previewPublish(id);
        })
        .post('/publish/:id', ({ params }) => {
          const { id } = parseOrThrow<IdParam>(idParamSchema, params);
          return service.publishCourseDraft(id);
        })
        .group('/ai', (aiApp) =>
          aiApp
            .post('/import-format', ({ body }) => service.importFormattedText(parseOrThrow<StudioImportFormatBody>(studioImportFormatBodySchema, body)))
            .post('/sentence-chunks', ({ body }) => service.generateSentenceChunks(parseOrThrow<StudioSentenceChunksBody>(studioSentenceChunksBodySchema, body)))
            .post('/knowledge-points', ({ body }) => service.generateKnowledgePoints(parseOrThrow<StudioKnowledgePointsBody>(studioKnowledgePointsBodySchema, body)))
            .post('/language-info', ({ body }) => service.generateLanguageInfo(parseOrThrow<StudioLanguageInfoBody>(studioLanguageInfoBodySchema, body)))
            .post('/story', ({ body }) => service.generateStory(parseOrThrow<StudioStoryBody>(studioStoryBodySchema, body))),
        ),
    );
}
