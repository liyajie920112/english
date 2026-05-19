ALTER TABLE "UserLegalConsent"
  ADD COLUMN IF NOT EXISTS "consentVersion" TEXT,
  ADD COLUMN IF NOT EXISTS "requiredDocsSnapshot" JSONB;

ALTER TABLE "UserLegalConsent"
  ALTER COLUMN "legalDocumentId" DROP NOT NULL,
  ALTER COLUMN "docType" DROP NOT NULL,
  ALTER COLUMN "version" DROP NOT NULL;

CREATE INDEX IF NOT EXISTS "UserLegalConsent_userId_consentedAt_idx"
  ON "UserLegalConsent"("userId", "consentedAt");
