/*
  Warnings:

  - You are about to drop the column `coverUrl` on the `Course` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "UserReviewSentence" DROP CONSTRAINT "UserReviewSentence_sentenceId_fkey";

-- DropForeignKey
ALTER TABLE "UserReviewSentence" DROP CONSTRAINT "UserReviewSentence_userId_fkey";

-- AlterTable
ALTER TABLE "Course" DROP COLUMN "coverUrl";

-- AlterTable
ALTER TABLE "UserChapterProgress" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "UserLearnedCourse" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "UserReviewSentence" ALTER COLUMN "updatedAt" DROP DEFAULT;
