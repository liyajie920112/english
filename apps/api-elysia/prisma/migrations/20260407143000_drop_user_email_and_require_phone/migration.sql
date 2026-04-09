ALTER TABLE "User"
ADD COLUMN IF NOT EXISTS "phone" TEXT;

UPDATE "User"
SET "phone" = CASE
  WHEN "phone" IS NOT NULL AND "phone" ~ '^1\d{10}$' THEN "phone"
  WHEN "email" ~ '^1\d{10}$' THEN "email"
  WHEN "email" ~ '^phone_1\d{10}@local\.english$' THEN regexp_replace("email", '^phone_(1\d{10})@local\.english$', '\1')
  ELSE NULL
END
WHERE "phone" IS NULL;

UPDATE "User"
SET "phone" = '17600000000'
WHERE "phone" IS NULL AND "name" = 'Admin';

UPDATE "User"
SET "phone" = ('1' || LPAD("id"::text, 10, '0'))
WHERE "phone" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "User_phone_key" ON "User"("phone");

ALTER TABLE "User"
ALTER COLUMN "phone" SET NOT NULL;

ALTER TABLE "User"
DROP COLUMN IF EXISTS "email";
