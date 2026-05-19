-- CreateTable
CREATE TABLE "LegalDocument" (
  "id" SERIAL NOT NULL,
  "docType" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LegalDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserLegalConsent" (
  "id" SERIAL NOT NULL,
  "userId" INTEGER NOT NULL,
  "legalDocumentId" INTEGER NOT NULL,
  "docType" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "consentedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ipHash" TEXT,
  "uaHash" TEXT,
  CONSTRAINT "UserLegalConsent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LegalDocument_docType_version_key" ON "LegalDocument"("docType", "version");
CREATE INDEX "LegalDocument_docType_status_publishedAt_idx" ON "LegalDocument"("docType", "status", "publishedAt");
CREATE INDEX "UserLegalConsent_userId_docType_consentedAt_idx" ON "UserLegalConsent"("userId", "docType", "consentedAt");
CREATE INDEX "UserLegalConsent_docType_version_consentedAt_idx" ON "UserLegalConsent"("docType", "version", "consentedAt");

-- AddForeignKey
ALTER TABLE "UserLegalConsent" ADD CONSTRAINT "UserLegalConsent_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserLegalConsent" ADD CONSTRAINT "UserLegalConsent_legalDocumentId_fkey"
  FOREIGN KEY ("legalDocumentId") REFERENCES "LegalDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
