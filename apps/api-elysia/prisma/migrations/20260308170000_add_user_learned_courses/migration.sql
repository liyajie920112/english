CREATE TABLE IF NOT EXISTS "UserLearnedCourse" (
  "userId" INTEGER NOT NULL,
  "courseId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastLearnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserLearnedCourse_pkey" PRIMARY KEY ("userId", "courseId")
);

CREATE INDEX IF NOT EXISTS "UserLearnedCourse_courseId_idx" ON "UserLearnedCourse"("courseId");
