import {
  LEGAL_DOC_STATUS,
  LEGAL_DOC_TYPE,
  type CreateLegalDocumentInput,
  type LegalConsentInput,
  type LegalDocType,
  type LegalListQuery,
  type UpdateLegalDocumentInput,
} from '@english/schemas';
import { createHash } from 'node:crypto';
import { marked } from 'marked';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

type LegalDocumentDto = {
  id: number;
  docType: LegalDocType;
  version: string;
  title: string;
  content: string;
  status: 'draft' | 'published';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type CurrentLegalResponse = {
  terms: LegalDocumentDto | null;
  privacy: LegalDocumentDto | null;
};

type LegalRequiredVersions = Partial<Record<LegalDocType, string>>;

type UserLegalStatus = {
  needsReconsent: boolean;
  required: {
    versionsByType: LegalRequiredVersions;
  };
};

function toDto(row: {
  id: number;
  docType: string;
  version: string;
  title: string;
  content: string;
  status: string;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): LegalDocumentDto {
  return {
    id: row.id,
    docType: row.docType as LegalDocType,
    version: row.version,
    title: row.title,
    content: row.content,
    status: row.status as 'draft' | 'published',
    publishedAt: row.publishedAt?.toISOString() || null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toPublicDto(row: {
  id: number;
  docType: string;
  version: string;
  title: string;
  content: string;
  contentHtml: string | null;
  status: string;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): LegalDocumentDto {
  return {
    id: row.id,
    docType: row.docType as LegalDocType,
    version: row.version,
    title: row.title,
    content: row.contentHtml || renderMarkdownToHtml(row.content),
    status: row.status as 'draft' | 'published',
    publishedAt: row.publishedAt?.toISOString() || null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function renderMarkdownToHtml(markdown: string): string {
  const source = String(markdown || '').trim();
  if (!source) return '';
  return marked.parse(source, { gfm: true, breaks: true }) as string;
}

function hashValue(raw: string | null | undefined) {
  const source = String(raw || '').trim();
  if (!source) return null;
  return createHash('sha256').update(source).digest('hex');
}

function resolveClientIp(headers: Record<string, string | undefined>) {
  const xf = headers['x-forwarded-for'];
  if (xf) return xf.split(',')[0].trim();
  return headers['x-real-ip'] || null;
}

export class LegalDocumentsService {
  async getCurrent(): Promise<CurrentLegalResponse> {
    const [terms, privacy] = await Promise.all([
      this.findCurrentByType(LEGAL_DOC_TYPE.TERMS),
      this.findCurrentByType(LEGAL_DOC_TYPE.PRIVACY),
    ]);
    return { terms, privacy };
  }

  async getPublicContent(docType: LegalDocType): Promise<LegalDocumentDto> {
    const doc = await this.findCurrentByType(docType);
    if (!doc) throw new HttpError(404, '协议内容不存在');
    return doc;
  }

  async listAdmin(query: LegalListQuery) {
    const rows = await prisma.legalDocument.findMany({
      where: {
        ...(query.docType ? { docType: query.docType } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: [{ docType: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map(toDto);
  }

  async create(input: CreateLegalDocumentInput) {
    try {
      const markdownContent = input.content.trim();
      const nextStatus = input.status || LEGAL_DOC_STATUS.DRAFT;
      const htmlContent = nextStatus === LEGAL_DOC_STATUS.PUBLISHED ? renderMarkdownToHtml(markdownContent) : null;
      const created = await prisma.legalDocument.create({
        data: {
          docType: input.docType,
          version: input.version,
          title: input.title.trim(),
          content: markdownContent,
          contentHtml: htmlContent,
          status: nextStatus,
          publishedAt: nextStatus === LEGAL_DOC_STATUS.PUBLISHED ? new Date() : null,
        },
      });

      if (created.status === LEGAL_DOC_STATUS.PUBLISHED) {
        await this.deactivateOtherPublished(created.id, created.docType as LegalDocType);
      }

      return toDto(created);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'P2002') throw new HttpError(409, '该协议版本已存在');
      throw error;
    }
  }

  async update(id: number, input: UpdateLegalDocumentInput) {
    const exists = await prisma.legalDocument.findUnique({ where: { id } });
    if (!exists) throw new HttpError(404, '协议不存在');

    const nextStatus = input.status || (exists.status as 'draft' | 'published');
    const nextMarkdownContent = input.content ? input.content.trim() : exists.content;
    const shouldGenerateHtml =
      nextStatus === LEGAL_DOC_STATUS.PUBLISHED &&
      (Boolean(input.content) || Boolean(input.status) || !exists.contentHtml);
    const nextHtmlContent = shouldGenerateHtml ? renderMarkdownToHtml(nextMarkdownContent) : exists.contentHtml;

    const updated = await prisma.legalDocument.update({
        data: {
          ...(input.version ? { version: input.version } : {}),
          ...(input.title ? { title: input.title.trim() } : {}),
          ...(input.content ? { content: nextMarkdownContent } : {}),
          ...(input.status ? { status: input.status } : {}),
          ...(input.status ? { publishedAt: input.status === LEGAL_DOC_STATUS.PUBLISHED ? new Date() : null } : {}),
          ...(nextStatus === LEGAL_DOC_STATUS.PUBLISHED ? { contentHtml: nextHtmlContent } : {}),
        },
        where: { id },
      });

    if (nextStatus === LEGAL_DOC_STATUS.PUBLISHED) {
      await this.deactivateOtherPublished(updated.id, updated.docType as LegalDocType);
    }

    return toDto(updated);
  }

  async publish(id: number) {
    const exists = await prisma.legalDocument.findUnique({ where: { id } });
    if (!exists) throw new HttpError(404, '协议不存在');

    const row = await prisma.legalDocument.update({
      where: { id },
      data: {
        status: LEGAL_DOC_STATUS.PUBLISHED,
        publishedAt: new Date(),
        contentHtml: renderMarkdownToHtml(exists.content),
      },
    });
    await this.deactivateOtherPublished(row.id, row.docType as LegalDocType);
    return toDto(row);
  }

  async getUserLegalStatus(userId: number): Promise<UserLegalStatus> {
    const requiredVersions = await this.getCurrentRequiredVersions();
    if (Object.keys(requiredVersions).length === 0) {
      return {
        needsReconsent: false,
        required: { versionsByType: {} },
      };
    }

    const latestConsent = await prisma.userLegalConsent.findFirst({
      where: { userId },
      orderBy: [{ consentedAt: 'desc' }, { id: 'desc' }],
      select: { requiredDocsSnapshot: true },
    });
    const snapshot = this.normalizeSnapshot(latestConsent?.requiredDocsSnapshot);
    const isCovered = this.isSnapshotCovered(requiredVersions, snapshot);

    return {
      needsReconsent: !isCovered,
      required: { versionsByType: requiredVersions },
    };
  }

  async consent(userId: number, input: LegalConsentInput, headers: Record<string, string | undefined>) {
    const legalStatus = await this.getUserLegalStatus(userId);
    const requiredVersions = legalStatus.required.versionsByType;
    const consentVersion = this.buildConsentVersion(requiredVersions);
    if (Object.keys(requiredVersions).length === 0) {
      throw new HttpError(400, '协议尚未发布，暂不可提交同意');
    }
    if (!legalStatus.needsReconsent) {
      await prisma.userLegalConsent.updateMany({
        where: { userId, consentVersion },
        data: { updatedAt: new Date() },
      });
      return {
        success: true,
        legalStatus,
      };
    }
    const versionsByType = this.extractVersionsByType(input);
    if (!this.isSnapshotCovered(requiredVersions, versionsByType)) {
      throw new HttpError(409, '协议版本已更新，请刷新后重试');
    }

    const ipHash = hashValue(resolveClientIp(headers));
    const uaHash = hashValue(headers['user-agent']);
    try {
      await prisma.userLegalConsent.create({
        data: {
          userId,
          consentVersion,
          requiredDocsSnapshot: requiredVersions,
          ipHash,
          uaHash,
        },
      });
    } catch (error) {
      if ((error as { code?: string })?.code !== 'P2002') throw error;
      await prisma.userLegalConsent.updateMany({
        where: { userId, consentVersion },
        data: { updatedAt: new Date(), ipHash, uaHash },
      });
    }

    return {
      success: true,
      legalStatus: {
        needsReconsent: false,
        required: { versionsByType: requiredVersions },
      },
    };
  }

  private async deactivateOtherPublished(id: number, docType: LegalDocType) {
    await prisma.legalDocument.updateMany({
      where: {
        docType,
        status: LEGAL_DOC_STATUS.PUBLISHED,
        NOT: { id },
      },
      data: {
        status: LEGAL_DOC_STATUS.DRAFT,
        publishedAt: null,
      },
    });
  }

  private async findCurrentByType(docType: LegalDocType) {
    const row = await prisma.legalDocument.findFirst({
      where: {
        docType,
        status: LEGAL_DOC_STATUS.PUBLISHED,
      },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    });
    return row ? toPublicDto(row) : null;
  }

  private async getCurrentRequiredVersions(): Promise<LegalRequiredVersions> {
    const docs = await prisma.legalDocument.findMany({
      where: { status: LEGAL_DOC_STATUS.PUBLISHED },
      select: { docType: true, version: true, publishedAt: true, id: true },
      orderBy: [{ docType: 'asc' }, { publishedAt: 'desc' }, { id: 'desc' }],
    });
    const required: LegalRequiredVersions = {};
    for (const row of docs) {
      const docType = row.docType as LegalDocType;
      if (!required[docType]) required[docType] = row.version;
    }
    return required;
  }

  private normalizeSnapshot(raw: unknown): LegalRequiredVersions {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const result: LegalRequiredVersions = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const next = String(value || '').trim();
      if (!next) continue;
      result[key as LegalDocType] = next;
    }
    return result;
  }

  private isSnapshotCovered(required: LegalRequiredVersions, snapshot: LegalRequiredVersions) {
    for (const [docType, version] of Object.entries(required)) {
      if (!version) continue;
      if ((snapshot as Record<string, string | undefined>)[docType] !== version) return false;
    }
    return true;
  }

  private buildConsentVersion(required: LegalRequiredVersions) {
    const normalized = Object.keys(required)
      .sort()
      .map((key) => `${key}:${required[key as LegalDocType] || ''}`)
      .join('|');
    return createHash('sha256').update(normalized).digest('hex').slice(0, 16);
  }

  private extractVersionsByType(input: LegalConsentInput): LegalRequiredVersions {
    const payload = input as LegalConsentInput & {
      versionsByType?: Record<string, string>;
      termsVersion?: string;
      privacyVersion?: string;
    };
    if (payload.versionsByType && typeof payload.versionsByType === 'object') {
      return this.normalizeSnapshot(payload.versionsByType);
    }
    const fallback: Record<string, string> = {};
    if (payload.termsVersion) fallback[LEGAL_DOC_TYPE.TERMS] = payload.termsVersion;
    if (payload.privacyVersion) fallback[LEGAL_DOC_TYPE.PRIVACY] = payload.privacyVersion;
    return this.normalizeSnapshot(fallback);
  }
}
