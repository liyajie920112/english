CREATE TABLE "public"."UserCheckin" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "checkinDate" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserCheckin_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserCheckin_userId_checkinDate_key" ON "public"."UserCheckin"("userId", "checkinDate");

CREATE INDEX "UserCheckin_userId_checkinDate_idx" ON "public"."UserCheckin"("userId", "checkinDate");

ALTER TABLE "public"."UserCheckin" ADD CONSTRAINT "UserCheckin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
