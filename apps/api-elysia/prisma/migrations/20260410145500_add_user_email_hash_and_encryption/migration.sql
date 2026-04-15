ALTER TABLE "User"
ADD COLUMN IF NOT EXISTS "emailHash" TEXT,
ADD COLUMN IF NOT EXISTS "emailEncrypted" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = current_schema() AND indexname = 'User_emailHash_key'
  ) THEN
    CREATE UNIQUE INDEX "User_emailHash_key" ON "User"("emailHash");
  END IF;
END $$;
