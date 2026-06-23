const SHANGHAI_TZ = 'Asia/Shanghai';

function getShanghaiDayKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SHANGHAI_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function partitionTodayReviewItems<T extends { lastReviewedAt: Date | null }>(
  items: T[],
  dayKey: string,
) {
  const completed: T[] = [];
  const remaining: T[] = [];

  for (const item of items) {
    if (item.lastReviewedAt && getShanghaiDayKey(item.lastReviewedAt) === dayKey) {
      completed.push(item);
    } else {
      remaining.push(item);
    }
  }

  return { completed, remaining };
}
