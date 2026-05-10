import { computed, ref } from 'vue';

export const HOME_PRACTICE_TREND_STORAGE_KEY = 'english.home.practice-trend.v1';

type DailyTrendRecord = {
  minutes: number;
  sessions: number;
};

type TrendStorage = {
  byDate: Record<string, DailyTrendRecord>;
};

export interface HomeTrendPoint {
  dateKey: string;
  label: string;
  minutes: number;
  sessions: number;
}

export interface HomeCalendarDay {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  signed: boolean;
  minutes: number;
  sessions: number;
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map((item) => Number(item));
  return new Date(year, (month || 1) - 1, day || 1);
}

function readTrendStorage(): TrendStorage {
  if (typeof window === 'undefined') return { byDate: {} };
  try {
    const raw = window.localStorage.getItem(HOME_PRACTICE_TREND_STORAGE_KEY);
    if (!raw) return { byDate: {} };
    const parsed = JSON.parse(raw) as Partial<TrendStorage>;
    const byDate = parsed.byDate && typeof parsed.byDate === 'object' ? parsed.byDate : {};
    const normalized: Record<string, DailyTrendRecord> = {};
    for (const [dateKey, value] of Object.entries(byDate)) {
      const record = value as Partial<DailyTrendRecord>;
      const minutes = Number(record.minutes);
      const sessions = Number(record.sessions);
      normalized[dateKey] = {
        minutes: Number.isFinite(minutes) ? Math.max(0, Math.floor(minutes)) : 0,
        sessions: Number.isFinite(sessions) ? Math.max(0, Math.floor(sessions)) : 0,
      };
    }
    return { byDate: normalized };
  } catch {
    return { byDate: {} };
  }
}

function writeTrendStorage(payload: TrendStorage) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(HOME_PRACTICE_TREND_STORAGE_KEY, JSON.stringify(payload));
}

export function useHomeDashboardStorage() {
  const trendStorage = ref<TrendStorage>(readTrendStorage());

  const todayKey = computed(() => toDateKey(new Date()));

  function ensureDayRecord(dateKey: string) {
    if (!trendStorage.value.byDate[dateKey]) {
      trendStorage.value.byDate[dateKey] = { minutes: 0, sessions: 0 };
    }
    return trendStorage.value.byDate[dateKey];
  }

  function syncTodayPractice(totalPracticeSeconds: number) {
    const dateKey = todayKey.value;
    const record = ensureDayRecord(dateKey);
    const minutes = Math.max(0, Math.floor(totalPracticeSeconds / 60));
    if (minutes > record.minutes) {
      if (record.minutes > 0 && minutes - record.minutes >= 8) {
        record.sessions += 1;
      } else if (record.minutes === 0 && minutes > 0) {
        record.sessions = Math.max(1, record.sessions);
      }
      record.minutes = minutes;
      writeTrendStorage(trendStorage.value);
    }
  }

  function markPracticeSessionStart() {
    const dateKey = todayKey.value;
    const record = ensureDayRecord(dateKey);
    record.sessions += 1;
    writeTrendStorage(trendStorage.value);
  }

  function buildWeeklyTrend(): HomeTrendPoint[] {
    return Array.from({ length: 7 }, (_, idx) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - idx));
      const dateKey = toDateKey(date);
      const record = trendStorage.value.byDate[dateKey] || { minutes: 0, sessions: 0 };
      const label = `${date.getMonth() + 1}/${date.getDate()}`;
      return { dateKey, label, minutes: record.minutes, sessions: record.sessions };
    });
  }

  function buildCalendarDays(monthDate: Date): HomeCalendarDay[] {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const firstWeekday = firstDay.getDay();
    const start = new Date(firstDay);
    start.setDate(firstDay.getDate() - firstWeekday);
    const today = todayKey.value;
    return Array.from({ length: 42 }, (_, idx) => {
      const date = new Date(start);
      date.setDate(start.getDate() + idx);
      const dateKey = toDateKey(date);
      const record = trendStorage.value.byDate[dateKey] || { minutes: 0, sessions: 0 };
      return {
        dateKey,
        dayNumber: date.getDate(),
        inCurrentMonth: date.getMonth() === month,
        isToday: dateKey === today,
        signed: false,
        minutes: record.minutes,
        sessions: record.sessions,
      };
    });
  }

  function getMonthLabel(monthDate: Date) {
    return `${monthDate.getFullYear()}年${monthDate.getMonth() + 1}月`;
  }

  function hydrate() {
    trendStorage.value = readTrendStorage();
  }

  return {
    syncTodayPractice,
    markPracticeSessionStart,
    buildWeeklyTrend,
    buildCalendarDays,
    getMonthLabel,
    hydrate,
    toDateKey,
    parseDateKey,
  };
}
