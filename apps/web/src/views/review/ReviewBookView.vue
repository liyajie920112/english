<script setup lang="ts">
import { Icon } from '@iconify/vue';
import WebShell from '../../components/WebShell.vue';
import ReviewBookCourseStrip from '../../components/review-book/ReviewBookCourseStrip.vue';
import ReviewBookFilterBar from '../../components/review-book/ReviewBookFilterBar.vue';
import ReviewBookRecordList from '../../components/review-book/ReviewBookRecordList.vue';
import ReviewBookSummaryPanel from '../../components/review-book/ReviewBookSummaryPanel.vue';
import {
  categoryOptions,
  formatReviewDateTime,
  itemAccentClass,
  type ReviewCategoryFilter,
  useReviewBook,
} from '../../composables/useReviewBook';

const {
  clearing,
  submittingId,
  archivingId,
  selectedCategory,
  selectedCourse,
  searchKeyword,
  smartReviewMode,
  activeDetailItem,
  errorMessage,
  todayPayload,
  listAnchorRef,
  totalRecordCount,
  tomorrowCount,
  sourceBarSegments,
  courseCards,
  visibleRecords,
  empty,
  smartReviewBadgeCount,
  selectedCategoryLabel,
  currentCourseLabel,
  openDetail,
  closeDetail,
  startSmartReview,
  exitSmartReview,
  submit,
  archive,
  clearVisibleItems,
  loading,
} = useReviewBook();

function setSelectedCategory(category: ReviewCategoryFilter) {
  selectedCategory.value = category;
}

function setSelectedCourse(courseKey: string) {
  selectedCourse.value = courseKey;
}

function setSearchKeyword(value: string) {
  searchKeyword.value = value;
}
</script>

<template>
  <WebShell active-menu="review">
    <div class="review-page mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-1 pb-10 pt-4">
      <ReviewBookSummaryPanel
        :total-record-count="totalRecordCount"
        :today-done-count="todayPayload.summary.doneCount"
        :today-due-count="todayPayload.summary.dueCount"
        :tomorrow-count="tomorrowCount"
        :completion-rate="todayPayload.summary.completionRate"
        :smart-review-badge-count="smartReviewBadgeCount"
        :source-segments="sourceBarSegments"
        :clearing="clearing"
        :can-clear="visibleRecords.length > 0"
        @start="startSmartReview"
        @clear="clearVisibleItems"
      />

      <ReviewBookCourseStrip :cards="courseCards" :selected-course="selectedCourse" @select="setSelectedCourse" />

      <section ref="listAnchorRef">
        <ReviewBookFilterBar
          :category-options="categoryOptions"
          :selected-category="selectedCategory"
          :selected-category-label="selectedCategoryLabel"
          :current-course-label="currentCourseLabel"
          :visible-count="visibleRecords.length"
          :smart-review-mode="smartReviewMode"
          :search-keyword="searchKeyword"
          @select-category="setSelectedCategory"
          @exit-smart-review="exitSmartReview"
          @update:searchKeyword="setSearchKeyword"
        />
      </section>

      <ReviewBookRecordList
        :records="visibleRecords"
        :loading="loading"
        :error-message="errorMessage"
        :empty="empty"
        :submitting-id="submittingId"
        :archiving-id="archivingId"
        @open-detail="openDetail"
        @submit="submit"
        @archive="archive"
      />
    </div>

    <teleport to="body">
      <div
        v-if="activeDetailItem"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/42 px-4 py-6 backdrop-blur-sm"
        @click.self="closeDetail"
      >
        <div class="detail-dialog w-full max-w-[760px] overflow-hidden rounded-[24px] bg-white shadow-[0_24px_70px_rgba(15,23,42,0.24)]">
          <div class="detail-header bg-gradient-to-r px-6 py-5 text-white" :class="itemAccentClass(activeDetailItem)">
            <div class="flex items-start justify-between gap-4">
              <div class="min-w-0">
                <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/72">
                  {{ activeDetailItem.sourceLabel }}
                </p>
                <h3 class="mt-2 text-[1.7rem] font-black leading-tight">
                  {{ activeDetailItem.targetText }}
                </h3>
              </div>
              <button type="button" class="close-button rounded-full bg-white/18 p-2 text-white transition hover:bg-white/26" @click="closeDetail">
                <Icon icon="solar:close-circle-linear" class="text-2xl" />
              </button>
            </div>
          </div>

          <div class="space-y-4 px-6 py-6">
            <div class="rounded-[20px] bg-slate-50 px-5 py-4">
              <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">释义 / 例句</p>
              <p class="mt-2 text-[16px] leading-7 text-slate-700">
                {{ activeDetailItem.targetMeaning || activeDetailItem.sentence?.chineseText || '暂无释义' }}
              </p>
              <p v-if="activeDetailItem.itemType === 'word' && activeDetailItem.sentence?.englishText" class="mt-3 text-[16px] italic leading-7 text-slate-600">
                {{ activeDetailItem.sentence.englishText }}
              </p>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <div class="rounded-[20px] bg-slate-50 px-5 py-4">
                <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">课程上下文</p>
                <p class="mt-2 text-[16px] font-semibold text-slate-800">{{ activeDetailItem.courseTitle }}</p>
                <p class="mt-1.5 text-[13px] leading-6 text-slate-500">{{ activeDetailItem.chapterTitle }}</p>
              </div>
              <div class="rounded-[20px] bg-slate-50 px-5 py-4">
                <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">记忆进度</p>
                <p class="mt-2 text-[16px] font-semibold text-slate-800">{{ activeDetailItem.memoryStageLabel }}</p>
                <p class="mt-1.5 text-[13px] leading-6 text-slate-500">下次复习：{{ formatReviewDateTime(activeDetailItem.nextReviewAt) }}</p>
              </div>
            </div>

            <div class="grid gap-3 sm:grid-cols-3">
              <div class="rounded-[18px] border border-slate-200 px-4 py-4">
                <p class="text-[12px] text-slate-400">复习次数</p>
                <p class="mt-2 text-[1.6rem] font-bold text-slate-800">{{ activeDetailItem.reviewCount }}</p>
              </div>
              <div class="rounded-[18px] border border-slate-200 px-4 py-4">
                <p class="text-[12px] text-slate-400">通过次数</p>
                <p class="mt-2 text-[1.6rem] font-bold text-emerald-500">{{ activeDetailItem.passCount }}</p>
              </div>
              <div class="rounded-[18px] border border-slate-200 px-4 py-4">
                <p class="text-[12px] text-slate-400">需巩固</p>
                <p class="mt-2 text-[1.6rem] font-bold text-rose-500">{{ activeDetailItem.failCount }}</p>
              </div>
            </div>

            <div class="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                class="flex-1 rounded-[16px] bg-emerald-500 px-5 py-3.5 text-[15px] font-bold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="submittingId === activeDetailItem.id"
                @click="submit(activeDetailItem, 'pass')"
              >
                我记住了
              </button>
              <button
                type="button"
                class="flex-1 rounded-[16px] bg-amber-400 px-5 py-3.5 text-[15px] font-bold text-slate-900 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="submittingId === activeDetailItem.id"
                @click="submit(activeDetailItem, 'fail')"
              >
                再复习一次
              </button>
              <button
                type="button"
                class="rounded-[16px] border border-slate-200 px-5 py-3.5 text-[14px] font-semibold text-slate-500 transition hover:border-rose-200 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="archivingId === activeDetailItem.id"
                @click="archive(activeDetailItem)"
              >
                移除
              </button>
            </div>
          </div>
        </div>
      </div>
    </teleport>
  </WebShell>
</template>

<style scoped>
.review-page {
  position: relative;
}

.review-page::before {
  content: '';
  position: absolute;
  inset: -16px auto auto -30px;
  width: 180px;
  height: 180px;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(255, 122, 89, 0.08) 0%, rgba(255, 122, 89, 0) 72%);
  pointer-events: none;
}

.review-page::after {
  content: '';
  position: absolute;
  right: -40px;
  top: 180px;
  width: 240px;
  height: 240px;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(59, 130, 246, 0.08) 0%, rgba(59, 130, 246, 0) 70%);
  pointer-events: none;
}

.review-page > * {
  position: relative;
  z-index: 1;
}

.detail-header {
  box-shadow: inset 0 -1px 0 rgba(255, 255, 255, 0.06);
}

@media (max-width: 767px) {
  .review-page::before,
  .review-page::after {
    display: none;
  }
}
</style>
