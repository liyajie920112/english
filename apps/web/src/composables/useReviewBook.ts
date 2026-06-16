import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { archiveReviewBookItem, getReviewBook, getTodayReviewBook, submitReviewBookItem } from '../api/content';
import type { ReviewBookItem, ReviewSourceType, ReviewTodayResponse } from '../api/types';

export type ReviewCategoryFilter = 'all' | 'wrong' | 'fav_sentence' | 'fav_word';
export type ReviewCourseFilter = 'all' | string;

export interface ReviewCourseCard {
  key: ReviewCourseFilter;
  title: string;
  subtitle: string;
  coverUrl?: string | null;
  count: number;
  dueCount: number;
  icon: string;
}

export interface ReviewSourceBarSegment {
  key: string;
  label: string;
  count: number;
  width: string;
  color: string;
}

export interface ReviewDisplayItem extends ReviewBookItem {
  dueToday: boolean;
  sourceLabel: string;
  memoryStageLabel: string;
  courseKey: string;
  courseTitle: string;
  chapterTitle: string;
  courseCoverUrl?: string | null;
  searchableText: string;
}

export const categoryOptions: Array<{ key: ReviewCategoryFilter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'wrong', label: '错题' },
  { key: 'fav_sentence', label: '收藏句子' },
  { key: 'fav_word', label: '收藏单词' },
];

const memoryStageLabels = ['初记', '次日', '巩固', '深化', '稳定', '长期'] as const;

export function resolveMemoryStageLabel(step: number) {
  return memoryStageLabels[Math.max(0, Math.min(memoryStageLabels.length - 1, step))];
}

export function formatReviewDateTime(value?: string | null) {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function itemTagClass(item: ReviewDisplayItem) {
  if (item.sourceType === 'wrong_sentence' || item.sourceType === 'wrong_word') {
    return 'border-rose-200 bg-rose-50 text-rose-600';
  }
  if (item.sourceType === 'fav_sentence') {
    return 'border-sky-200 bg-sky-50 text-sky-600';
  }
  return 'border-violet-200 bg-violet-50 text-violet-600';
}

export function itemAccentClass(item: ReviewDisplayItem) {
  if (item.sourceType === 'wrong_sentence' || item.sourceType === 'wrong_word') return 'from-rose-500/90 to-orange-400/85';
  if (item.sourceType === 'fav_sentence') return 'from-sky-500/90 to-cyan-400/85';
  return 'from-violet-500/90 to-indigo-500/85';
}

export function useReviewBook() {
  const loading = shallowRef(true);
  const clearing = shallowRef(false);
  const submittingId = shallowRef<number | null>(null);
  const archivingId = shallowRef<number | null>(null);
  const selectedCategory = shallowRef<ReviewCategoryFilter>('all');
  const selectedCourse = shallowRef<ReviewCourseFilter>('all');
  const searchKeyword = shallowRef('');
  const smartReviewMode = shallowRef(false);
  const activeDetailId = shallowRef<number | null>(null);
  const errorMessage = shallowRef('');
  const todayPayload = shallowRef<ReviewTodayResponse>({
    summary: { total: 0, dueCount: 0, doneCount: 0, remainingCount: 0, completionRate: 0, dailyLimit: 20 },
    items: [],
  });
  const libraryItems = shallowRef<ReviewBookItem[]>([]);
  const listAnchorRef = ref<HTMLElement | null>(null);

  const dueItemIdSet = computed(() => new Set(todayPayload.value.items.map((item) => item.id)));

  const displayItems = computed<ReviewDisplayItem[]>(() =>
    libraryItems.value.map((item) => {
      const course = item.sentence?.chapter.course;
      const chapter = item.sentence?.chapter;
      const sourceLabelMap: Record<ReviewSourceType, string> = {
        wrong_sentence: '错题',
        wrong_word: '错词',
        fav_sentence: '收藏句子',
        fav_word: '收藏单词',
      };

      return {
        ...item,
        dueToday: dueItemIdSet.value.has(item.id),
        sourceLabel: sourceLabelMap[item.sourceType],
        memoryStageLabel: resolveMemoryStageLabel(item.srsStep),
        courseKey: course?.publicId || 'uncategorized',
        courseTitle: course?.title || '未关联课程',
        chapterTitle: chapter?.title || (item.itemType === 'word' ? '单词复习' : '句子复习'),
        courseCoverUrl: course?.coverUrl || null,
        searchableText: [item.targetText, item.targetMeaning, item.sentence?.englishText, item.sentence?.chineseText, course?.title, chapter?.title]
          .filter(Boolean)
          .join(' ')
          .toLowerCase(),
      };
    }),
  );

  const totalRecordCount = computed(() => displayItems.value.length);
  const wrongRecordCount = computed(() => displayItems.value.filter((item) => item.sourceType === 'wrong_sentence' || item.sourceType === 'wrong_word').length);
  const favoriteSentenceCount = computed(() => displayItems.value.filter((item) => item.sourceType === 'fav_sentence').length);
  const favoriteWordCount = computed(() => displayItems.value.filter((item) => item.sourceType === 'fav_word').length);
  const tomorrowCount = computed(() => {
    const now = new Date();
    const start = new Date(now);
    start.setHours(24, 0, 0, 0);
    const end = new Date(start);
    end.setHours(48, 0, 0, 0);
    return displayItems.value.filter((item) => {
      const next = new Date(item.nextReviewAt);
      return next >= start && next < end;
    }).length;
  });

  const sourceBarSegments = computed<ReviewSourceBarSegment[]>(() => {
    const total = Math.max(1, wrongRecordCount.value + favoriteSentenceCount.value + favoriteWordCount.value);
    return [
      { key: 'wrong', label: '错题', count: wrongRecordCount.value, width: `${(wrongRecordCount.value / total) * 100}%`, color: '#f43f5e' },
      { key: 'fav_sentence', label: '收藏句子', count: favoriteSentenceCount.value, width: `${(favoriteSentenceCount.value / total) * 100}%`, color: '#8b5cf6' },
      { key: 'fav_word', label: '收藏单词', count: favoriteWordCount.value, width: `${(favoriteWordCount.value / total) * 100}%`, color: '#38bdf8' },
    ];
  });

  const filteredByCategory = computed(() =>
    displayItems.value.filter((item) => {
      if (selectedCategory.value === 'wrong') {
        return item.sourceType === 'wrong_sentence' || item.sourceType === 'wrong_word';
      }
      if (selectedCategory.value === 'fav_sentence') return item.sourceType === 'fav_sentence';
      if (selectedCategory.value === 'fav_word') return item.sourceType === 'fav_word';
      return true;
    }),
  );

  const filteredBySearch = computed(() => {
    const keyword = searchKeyword.value.trim().toLowerCase();
    if (!keyword) return filteredByCategory.value;
    return filteredByCategory.value.filter((item) => item.searchableText.includes(keyword));
  });

  const courseCards = computed<ReviewCourseCard[]>(() => {
    const records = smartReviewMode.value ? filteredBySearch.value.filter((item) => item.dueToday) : filteredBySearch.value;
    const totalDue = records.filter((item) => item.dueToday).length;
    const cards: ReviewCourseCard[] = [
      {
        key: 'all',
        title: '全部课程',
        subtitle: `${records.length}条记录`,
        count: records.length,
        dueCount: totalDue,
        icon: 'solar:notebook-bookmark-bold-duotone',
      },
    ];

    const courseMap = new Map<string, ReviewCourseCard>();
    for (const item of records) {
      const existing = courseMap.get(item.courseKey);
      if (existing) {
        existing.count += 1;
        if (item.dueToday) existing.dueCount += 1;
        continue;
      }

      courseMap.set(item.courseKey, {
        key: item.courseKey,
        title: item.courseTitle,
        subtitle: item.chapterTitle,
        coverUrl: item.courseCoverUrl || null,
        count: 1,
        dueCount: item.dueToday ? 1 : 0,
        icon: item.courseKey === 'uncategorized' ? 'solar:bookmark-circle-bold-duotone' : 'solar:book-bookmark-bold-duotone',
      });
    }

    return cards.concat(
      [...courseMap.values()].sort((a, b) => {
        if (a.key === 'uncategorized') return 1;
        if (b.key === 'uncategorized') return -1;
        return b.count - a.count;
      }),
    );
  });

  const visibleRecords = computed(() => {
    const records = filteredBySearch.value.filter((item) => {
      if (smartReviewMode.value && !item.dueToday) return false;
      if (selectedCourse.value !== 'all' && item.courseKey !== selectedCourse.value) return false;
      return true;
    });

    return records.sort((a, b) => {
      if (Number(b.dueToday) !== Number(a.dueToday)) return Number(b.dueToday) - Number(a.dueToday);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  });

  const activeDetailItem = computed(() => displayItems.value.find((item) => item.id === activeDetailId.value) || null);
  const empty = computed(() => !loading.value && !errorMessage.value && visibleRecords.value.length === 0);
  const smartReviewBadgeCount = computed(() => todayPayload.value.summary.remainingCount || todayPayload.value.summary.dueCount);
  const selectedCategoryLabel = computed(() => categoryOptions.find((item) => item.key === selectedCategory.value)?.label || '全部');
  const currentCourseLabel = computed(() => courseCards.value.find((item) => item.key === selectedCourse.value)?.title || '全部课程');

  async function load() {
    loading.value = true;
    errorMessage.value = '';
    try {
      const [today, library] = await Promise.all([getTodayReviewBook(), getReviewBook()]);
      todayPayload.value = today;
      libraryItems.value = library;
    } catch (error: any) {
      errorMessage.value = error?.response?.data?.message || '复习本加载失败，请稍后重试';
    } finally {
      loading.value = false;
    }
  }

  onMounted(load);

  watch([selectedCategory, searchKeyword, smartReviewMode, courseCards], () => {
    if (selectedCourse.value === 'all') return;
    const exists = courseCards.value.some((item) => item.key === selectedCourse.value);
    if (!exists) selectedCourse.value = 'all';
  });

  watch(visibleRecords, (records) => {
    if (!activeDetailId.value) return;
    if (!records.some((item) => item.id === activeDetailId.value)) {
      const fallback = records[0];
      activeDetailId.value = fallback?.id ?? null;
    }
  });

  function openDetail(item: ReviewDisplayItem) {
    activeDetailId.value = item.id;
  }

  function closeDetail() {
    activeDetailId.value = null;
  }

  function scrollToList() {
    listAnchorRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function startSmartReview() {
    smartReviewMode.value = true;
    selectedCourse.value = 'all';
    scrollToList();
    const next = visibleRecords.value.find((item) => item.dueToday) || visibleRecords.value[0];
    if (next) {
      activeDetailId.value = next.id;
    }
  }

  function exitSmartReview() {
    smartReviewMode.value = false;
    closeDetail();
  }

  async function submit(item: ReviewDisplayItem, result: 'pass' | 'fail') {
    submittingId.value = item.id;
    try {
      await submitReviewBookItem(item.id, result);
      await load();
      if (smartReviewMode.value) {
        const nextDue = visibleRecords.value.find((entry) => entry.dueToday);
        activeDetailId.value = nextDue?.id ?? null;
      } else {
        activeDetailId.value = displayItems.value.find((entry) => entry.id === item.id)?.id ?? null;
      }
    } catch (error: any) {
      errorMessage.value = error?.response?.data?.message || '提交复习结果失败';
    } finally {
      submittingId.value = null;
    }
  }

  async function archive(item: ReviewDisplayItem) {
    archivingId.value = item.id;
    try {
      await archiveReviewBookItem(item.id);
      if (activeDetailId.value === item.id) {
        activeDetailId.value = null;
      }
      await load();
    } catch (error: any) {
      errorMessage.value = error?.response?.data?.message || '移除复习项失败';
    } finally {
      archivingId.value = null;
    }
  }

  async function clearVisibleItems() {
    if (!visibleRecords.value.length) return;
    const shouldClear = window.confirm(`确认清空当前可见的 ${visibleRecords.value.length} 条复习记录吗？`);
    if (!shouldClear) return;

    clearing.value = true;
    errorMessage.value = '';
    try {
      await Promise.all(visibleRecords.value.map((item) => archiveReviewBookItem(item.id)));
      closeDetail();
      await load();
    } catch (error: any) {
      errorMessage.value = error?.response?.data?.message || '清空复习记录失败';
    } finally {
      clearing.value = false;
    }
  }

  return {
    loading,
    clearing,
    submittingId,
    archivingId,
    selectedCategory,
    selectedCourse,
    searchKeyword,
    smartReviewMode,
    activeDetailId,
    errorMessage,
    todayPayload,
    libraryItems,
    listAnchorRef,
    displayItems,
    totalRecordCount,
    wrongRecordCount,
    favoriteSentenceCount,
    favoriteWordCount,
    tomorrowCount,
    sourceBarSegments,
    filteredByCategory,
    filteredBySearch,
    courseCards,
    visibleRecords,
    activeDetailItem,
    empty,
    smartReviewBadgeCount,
    selectedCategoryLabel,
    currentCourseLabel,
    load,
    openDetail,
    closeDetail,
    startSmartReview,
    exitSmartReview,
    submit,
    archive,
    clearVisibleItems,
  };
}
