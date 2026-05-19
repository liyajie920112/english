-- 清理 UserLegalConsent 历史遗留字段（不删除任何记录）
-- 仅移除已废弃列及其约束/索引。

DROP INDEX IF EXISTS "UserLegalConsent_userId_docType_consentedAt_idx";
DROP INDEX IF EXISTS "UserLegalConsent_docType_version_consentedAt_idx";

ALTER TABLE "UserLegalConsent"
  DROP CONSTRAINT IF EXISTS "UserLegalConsent_legalDocumentId_fkey";

ALTER TABLE "UserLegalConsent"
  DROP COLUMN IF EXISTS "legalDocumentId",
  DROP COLUMN IF EXISTS "docType",
  DROP COLUMN IF EXISTS "version";
