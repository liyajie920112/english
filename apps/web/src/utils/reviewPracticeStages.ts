type ReviewQuestionStage = {
  reviewItems: Array<{ id: number }>;
};

export function shouldDeferReviewItemSubmission(
  questions: ReviewQuestionStage[],
  currentIndex: number,
  reviewItemId: number,
) {
  return questions
    .slice(currentIndex + 1)
    .some((question) => question.reviewItems.some((item) => item.id === reviewItemId));
}
