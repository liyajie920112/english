ALTER TABLE "LegalDocument"
ADD COLUMN IF NOT EXISTS "contentHtml" TEXT;

UPDATE "LegalDocument"
SET "contentHtml" = "content"
WHERE "status" = 'published'
  AND ("contentHtml" IS NULL OR "contentHtml" = '');
