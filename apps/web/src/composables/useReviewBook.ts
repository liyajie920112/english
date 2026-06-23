import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { archiveReviewBookItem, clearReviewBookItems, getReviewBook, getTodayReviewBook, submitReviewBookItem } from '../api/content';
import type { ReviewBookCourseFacet, ReviewBookItem, ReviewSourceType, ReviewTodayResponse } from '../api/types';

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

export function useReviewBook() {
  const pageSize = 20;
  const router = useRouter();
  const loading = shallowRef(true);
  const clearing = shallowRef(false);
  const submittingId = shallowRef<number | null>(null);
  const archivingId = shallowRef<number | null>(null);
  const selectedCategory = shallowRef<ReviewCategoryFilter>('all');
  const selectedCourse = shallowRef<ReviewCourseFilter>('all');
  const searchKeyword = shallowRef('');
  const smartReviewMode = shallowRef(false);
  const reviewCompletePromptVisible = shallowRef(false);
  const clearPromptVisible = shallowRef(false);
  const activeDetailId = shallowRef<number | null>(null);
  const errorMessage = shallowRef('');
  const todayPayload = shallowRef<ReviewTodayResponse>({
    summary: { total: 0, dueCount: 0, doneCount: 0, remainingCount: 0, completionRate: 0, dailyLimit: 20 },
    items: [],
  });
  const libraryItems = shallowRef<ReviewBookItem[]>([]);
  const courseFacets = shallowRef<ReviewBookCourseFacet[]>([]);
  const page = shallowRef(1);
  const total = shallowRef(0);
  const totalPages = shallowRef(1);
  const totalRecords = shallowRef(0);
  const libraryTomorrowCount = shallowRef(0);
  const listAnchorRef = ref<HTMLElement | null>(null);
  let libraryRequestId = 0;
  let searchTimer: ReturnType<typeof setTimeout> | null = null;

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

  const totalRecordCount = computed(() => totalRecords.value);
  const tomorrowCount = computed(() => libraryTomorrowCount.value);

  const courseCards = computed<ReviewCourseCard[]>(() => {
    const facetTotal = courseFacets.value.reduce((sum, item) => sum + item.count, 0);
    const totalDue = courseFacets.value.reduce((sum, item) => sum + item.dueCount, 0);
    const cards: ReviewCourseCard[] = [
      {
        key: 'all',
        title: '全部课程',
        subtitle: `${facetTotal}条记录`,
        count: facetTotal,
        dueCount: totalDue,
        icon: 'solar:notebook-bookmark-bold-duotone',
      },
    ];

    return cards.concat(
      courseFacets.value.map((item) => ({
        ...item,
        icon: item.key === 'uncategorized' ? 'solar:bookmark-circle-bold-duotone' : 'solar:book-bookmark-bold-duotone',
      })),
    );
  });

  const visibleRecords = computed(() => displayItems.value);

  const activeDetailItem = computed(() => displayItems.value.find((item) => item.id === activeDetailId.value) || null);
  const empty = computed(() => !loading.value && !errorMessage.value && visibleRecords.value.length === 0);
  const smartReviewBadgeCount = computed(() => todayPayload.value.summary.remainingCount || todayPayload.value.summary.dueCount);
  const selectedCategoryLabel = computed(() => categoryOptions.find((item) => item.key === selectedCategory.value)?.label || '全部');
  const currentCourseLabel = computed(() => courseCards.value.find((item) => item.key === selectedCourse.value)?.title || '全部课程');

  async function loadLibrary() {
    const requestId = ++libraryRequestId;
    loading.value = true;
    errorMessage.value = '';
    try {
      const library = await getReviewBook({
        page: page.value,
        pageSize,
        keyword: searchKeyword.value.trim(),
        category: selectedCategory.value,
        coursePublicId: selectedCourse.value === 'all' ? undefined : selectedCourse.value,
        dueToday: smartReviewMode.value,
      });
      if (requestId !== libraryRequestId) return;
      if (library.pagination.page !== page.value) {
        page.value = library.pagination.page;
        await loadLibrary();
        return;
      }
      libraryItems.value = library.items;
      courseFacets.value = library.courseFacets;
      total.value = library.pagination.total;
      totalPages.value = library.pagination.totalPages;
      totalRecords.value = library.totalRecords;
      libraryTomorrowCount.value = library.tomorrowCount;
    } catch (error: any) {
      if (requestId !== libraryRequestId) return;
      errorMessage.value = error?.response?.data?.message || '复习本加载失败，请稍后重试';
    } finally {
      if (requestId === libraryRequestId) loading.value = false;
    }
  }

  async function load() {
    try {
      const [today] = await Promise.all([getTodayReviewBook(), loadLibrary()]);
      todayPayload.value = today;
    } catch (error: any) {
      errorMessage.value = error?.response?.data?.message || '复习本加载失败，请稍后重试';
      loading.value = false;
    }
  }

  onMounted(() => {
    void load();
  });

  watch([selectedCategory, selectedCourse, smartReviewMode], () => {
    page.value = 1;
    closeDetail();
    void loadLibrary();
  });

  watch(searchKeyword, () => {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      page.value = 1;
      closeDetail();
      void loadLibrary();
    }, 300);
  });

  watch(courseCards, (cards) => {
    if (selectedCourse.value === 'all') return;
    if (!cards.some((item) => item.key === selectedCourse.value)) {
      selectedCourse.value = 'all';
    }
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
    if (!smartReviewBadgeCount.value) {
      reviewCompletePromptVisible.value = true;
      return;
    }
    void router.push({ name: 'review-practice' });
  }

  function closeReviewCompletePrompt() {
    reviewCompletePromptVisible.value = false;
  }

  function openTodayList() {
    smartReviewMode.value = true;
    selectedCourse.value = 'all';
    closeDetail();
    scrollToList();
  }

  function exitSmartReview() {
    smartReviewMode.value = false;
    closeDetail();
  }

  function goToPage(nextPage: number) {
    const normalized = Math.min(Math.max(nextPage, 1), totalPages.value);
    if (normalized === page.value) return;
    page.value = normalized;
    closeDetail();
    void loadLibrary().then(scrollToList);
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

  function openClearPrompt() {
    if (!total.value || clearing.value) return;
    clearPromptVisible.value = true;
  }

  function closeClearPrompt() {
    if (clearing.value) return;
    clearPromptVisible.value = false;
  }

  async function clearVisibleItems() {
    if (!total.value || clearing.value) return;
    clearing.value = true;
    errorMessage.value = '';
    try {
      await clearReviewBookItems({
        keyword: searchKeyword.value.trim() || undefined,
        category: selectedCategory.value,
        coursePublicId: selectedCourse.value === 'all' ? undefined : selectedCourse.value,
        dueToday: smartReviewMode.value,
      });
      clearPromptVisible.value = false;
      page.value = 1;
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
    reviewCompletePromptVisible,
    clearPromptVisible,
    activeDetailId,
    errorMessage,
    todayPayload,
    libraryItems,
    page,
    total,
    totalPages,
    listAnchorRef,
    displayItems,
    totalRecordCount,
    tomorrowCount,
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
    closeReviewCompletePrompt,
    openClearPrompt,
    closeClearPrompt,
    openTodayList,
    exitSmartReview,
    goToPage,
    submit,
    archive,
    clearVisibleItems,
  };
}
