ALTER TABLE "Sentence" DROP CONSTRAINT IF EXISTS "Sentence_chapterId_fkey";
ALTER TABLE "Chapter" DROP CONSTRAINT IF EXISTS "Chapter_courseId_fkey";
ALTER TABLE "Course" DROP CONSTRAINT IF EXISTS "Course_categoryId_fkey";
ALTER TABLE "CourseCategory" DROP CONSTRAINT IF EXISTS "CourseCategory_parentId_fkey";
