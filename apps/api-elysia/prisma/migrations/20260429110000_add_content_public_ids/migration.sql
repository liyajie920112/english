ALTER TABLE "Course" ADD COLUMN "publicId" TEXT;
ALTER TABLE "Chapter" ADD COLUMN "publicId" TEXT;
ALTER TABLE "Sentence" ADD COLUMN "publicId" TEXT;

CREATE UNIQUE INDEX "Course_publicId_key" ON "Course"("publicId");
CREATE UNIQUE INDEX "Chapter_publicId_key" ON "Chapter"("publicId");
CREATE UNIQUE INDEX "Sentence_publicId_key" ON "Sentence"("publicId");
