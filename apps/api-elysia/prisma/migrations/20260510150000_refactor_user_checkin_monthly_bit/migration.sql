CREATE TABLE "public"."UserCheckin_new" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "monthKey" TEXT NOT NULL,
    "dayBits" BIT(31) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserCheckin_new_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserCheckin_new_userId_monthKey_key" ON "public"."UserCheckin_new"("userId", "monthKey");
CREATE INDEX "UserCheckin_new_userId_monthKey_idx" ON "public"."UserCheckin_new"("userId", "monthKey");

ALTER TABLE "public"."UserCheckin_new" ADD CONSTRAINT "UserCheckin_new_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "public"."UserCheckin_new" ("userId", "monthKey", "dayBits", "createdAt", "updatedAt")
WITH normalized AS (
  SELECT
    "userId",
    SUBSTRING("checkinDate", 1, 7) AS "monthKey",
    CAST(SUBSTRING("checkinDate", 9, 2) AS INTEGER) AS "dayNum",
    "createdAt"
  FROM "public"."UserCheckin"
  WHERE "checkinDate" ~ '^\d{4}-\d{2}-\d{2}$'
),
grouped AS (
  SELECT
    "userId",
    "monthKey",
    ARRAY_AGG(DISTINCT "dayNum") AS "signedDays",
    MIN("createdAt") AS "firstCreatedAt"
  FROM normalized
  GROUP BY "userId", "monthKey"
)
SELECT
  g."userId",
  g."monthKey",
  (
    SELECT STRING_AGG(
      CASE WHEN d = ANY(g."signedDays") THEN '1' ELSE '0' END,
      '' ORDER BY d
    )::BIT(31)
    FROM GENERATE_SERIES(1, 31) AS d
  ) AS "dayBits",
  g."firstCreatedAt",
  CURRENT_TIMESTAMP
FROM grouped g;

DROP TABLE "public"."UserCheckin";

ALTER TABLE "public"."UserCheckin_new" RENAME TO "UserCheckin";
ALTER INDEX "UserCheckin_new_userId_monthKey_key" RENAME TO "UserCheckin_userId_monthKey_key";
ALTER INDEX "UserCheckin_new_userId_monthKey_idx" RENAME TO "UserCheckin_userId_monthKey_idx";
