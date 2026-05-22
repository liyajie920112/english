-- DropForeignKey (safe for fresh databases where UserCheckin is not yet created)
ALTER TABLE IF EXISTS "public"."UserCheckin" DROP CONSTRAINT IF EXISTS "UserCheckin_userId_fkey";
