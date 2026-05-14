export const CHAPTER_SECURE_PUBLISH_STATUS = {
  UNPUBLISHED: 0,
  PUBLISHED: 1,
} as const;

export type ChapterSecurePublishStatus =
  (typeof CHAPTER_SECURE_PUBLISH_STATUS)[keyof typeof CHAPTER_SECURE_PUBLISH_STATUS];

