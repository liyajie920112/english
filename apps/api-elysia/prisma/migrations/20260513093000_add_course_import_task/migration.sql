-- CreateTable
CREATE TABLE "CourseImportTask" (
    "id" SERIAL NOT NULL,
    "taskId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "fileName" TEXT,
    "dryRun" BOOLEAN NOT NULL DEFAULT false,
    "conflictStrategy" TEXT NOT NULL DEFAULT 'overwrite',
    "totalCourses" INTEGER NOT NULL DEFAULT 0,
    "totalChapters" INTEGER NOT NULL DEFAULT 0,
    "totalSentences" INTEGER NOT NULL DEFAULT 0,
    "totalSecurePayloads" INTEGER NOT NULL DEFAULT 0,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "summary" JSONB,
    "failedItems" JSONB,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "operatorId" INTEGER,

    CONSTRAINT "CourseImportTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CourseImportTask_taskId_key" ON "CourseImportTask"("taskId");

-- CreateIndex
CREATE INDEX "CourseImportTask_status_createdAt_idx" ON "CourseImportTask"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CourseImportTask_operatorId_createdAt_idx" ON "CourseImportTask"("operatorId", "createdAt");

-- AddForeignKey
ALTER TABLE "CourseImportTask" ADD CONSTRAINT "CourseImportTask_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
