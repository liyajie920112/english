-- 保留全部历史记录，不删除数据：
-- 对重复的 (userId, consentVersion) 旧记录加后缀，确保可建立唯一约束。
WITH duplicates AS (
  SELECT
    id,
    "userId",
    "consentVersion",
    ROW_NUMBER() OVER (
      PARTITION BY "userId", "consentVersion"
      ORDER BY "consentedAt" DESC, id DESC
    ) AS rn
  FROM "UserLegalConsent"
  WHERE "consentVersion" IS NOT NULL
)
UPDATE "UserLegalConsent" t
SET "consentVersion" = t."consentVersion" || '#legacy-' || t.id::text
FROM duplicates d
WHERE t.id = d.id
  AND d.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "UserLegalConsent_userId_consentVersion_key"
  ON "UserLegalConsent"("userId", "consentVersion");
