ALTER TABLE "User"
ADD COLUMN IF NOT EXISTS "phoneHash" TEXT,
ADD COLUMN IF NOT EXISTS "phoneEncrypted" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = current_schema() AND indexname = 'User_phoneHash_key'
  ) THEN
    CREATE UNIQUE INDEX "User_phoneHash_key" ON "User"("phoneHash");
  END IF;
END $$;

UPDATE "User"
SET "email" = regexp_replace("email", '^phone_(1\\d{10})@local\\.english$', '\\1')
WHERE "email" ~ '^phone_1\\d{10}@local\\.english$';
