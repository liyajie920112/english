-- AlterTable
ALTER TABLE "public"."User"
ADD COLUMN "vipPermanent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "vipExpireAt" TIMESTAMP(3);
