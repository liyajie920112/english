export interface PracticeScoreItemInput {
  completed: boolean;
  tryCount: number;
  revealed: boolean;
  elapsedSeconds: number;
}

export interface PracticeScoreBreakdown {
  completion: number;
  accuracy: number;
  hintControl: number;
  pace: number;
}

export interface PracticeItemScoreResult {
  score: number;
  breakdown: PracticeScoreBreakdown;
}

export interface PracticeSummaryInput {
  items: PracticeScoreItemInput[];
}

export interface PracticeSummaryResult {
  hasScore: true;
  score: number;
  maxScore: number;
  scoreRate: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  breakdown: PracticeScoreBreakdown;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function paceScoreForItemSeconds(value: number) {
  if (value <= 20) return 10;
  if (value <= 35) return 8;
  if (value <= 50) return 6;
  if (value <= 70) return 4;
  return 2;
}

function accuracyScoreForTryCount(tryCount: number) {
  if (tryCount <= 1) return 30;
  if (tryCount === 2) return 22;
  if (tryCount === 3) return 16;
  return 10;
}

function gradeFromRate(scoreRate: number): PracticeSummaryResult['grade'] {
  if (scoreRate >= 90) return 'S';
  if (scoreRate >= 80) return 'A';
  if (scoreRate >= 65) return 'B';
  if (scoreRate >= 50) return 'C';
  return 'D';
}

export function calculatePracticeItemScore(input: PracticeScoreItemInput): PracticeItemScoreResult {
  if (!input.completed) {
    return {
      score: 0,
      breakdown: {
        completion: 0,
        accuracy: 0,
        hintControl: 0,
        pace: 0,
      },
    };
  }

  const completion = 40;
  const accuracy = accuracyScoreForTryCount(Math.max(input.tryCount, 1));
  const hintControl = input.revealed ? 0 : 20;
  const pace = paceScoreForItemSeconds(Math.max(input.elapsedSeconds, 0));
  const score = clamp(completion + accuracy + hintControl + pace, 0, 100);

  return {
    score,
    breakdown: {
      completion,
      accuracy,
      hintControl,
      pace,
    },
  };
}

export function calculatePracticeSummary(input: PracticeSummaryInput): PracticeSummaryResult {
  const maxScore = input.items.length * 100;

  const aggregate = input.items.reduce(
    (acc, item) => {
      const itemScore = calculatePracticeItemScore(item);
      acc.score += itemScore.score;
      acc.breakdown.completion += itemScore.breakdown.completion;
      acc.breakdown.accuracy += itemScore.breakdown.accuracy;
      acc.breakdown.hintControl += itemScore.breakdown.hintControl;
      acc.breakdown.pace += itemScore.breakdown.pace;
      return acc;
    },
    {
      score: 0,
      breakdown: {
        completion: 0,
        accuracy: 0,
        hintControl: 0,
        pace: 0,
      } satisfies PracticeScoreBreakdown,
    },
  );

  const scoreRate = maxScore > 0 ? Math.round((aggregate.score / maxScore) * 100) : 0;

  return {
    hasScore: true,
    score: aggregate.score,
    maxScore,
    scoreRate,
    grade: gradeFromRate(scoreRate),
    breakdown: aggregate.breakdown,
  };
}
