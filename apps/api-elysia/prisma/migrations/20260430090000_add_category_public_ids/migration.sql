ALTER TABLE "CourseCategory" ADD COLUMN "publicId" TEXT;

CREATE UNIQUE INDEX "CourseCategory_publicId_key" ON "CourseCategory"("publicId");
