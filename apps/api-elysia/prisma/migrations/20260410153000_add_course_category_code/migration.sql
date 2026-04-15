ALTER TABLE "CourseCategory"
ADD COLUMN IF NOT EXISTS "code" TEXT;

UPDATE "CourseCategory"
SET "code" = CONCAT('cat_', "id"::text)
WHERE "code" IS NULL OR btrim("code") = '';

ALTER TABLE "CourseCategory"
ALTER COLUMN "code" SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = current_schema() AND indexname = 'CourseCategory_code_key'
  ) THEN
    CREATE UNIQUE INDEX "CourseCategory_code_key" ON "CourseCategory"("code");
  END IF;
END $$;
