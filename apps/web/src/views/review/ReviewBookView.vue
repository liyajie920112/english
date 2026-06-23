<script setup lang="ts">
import { Icon } from '@iconify/vue';
import WebShell from '../../components/WebShell.vue';
import ReviewBookCourseStrip from '../../components/review-book/ReviewBookCourseStrip.vue';
import ReviewBookFilterBar from '../../components/review-book/ReviewBookFilterBar.vue';
import ReviewBookPagination from '../../components/review-book/ReviewBookPagination.vue';
import ReviewBookRecordList from '../../components/review-book/ReviewBookRecordList.vue';
import ReviewBookSummaryPanel from '../../components/review-book/ReviewBookSummaryPanel.vue';
import {
  categoryOptions,
  formatReviewDateTime,
  type ReviewCategoryFilter,
  type ReviewDisplayItem,
  useReviewBook,
} from '../../composables/useReviewBook';

const {
  clearing,
  archivingId,
  selectedCategory,
  selectedCourse,
  searchKeyword,
  smartReviewMode,
  reviewCompletePromptVisible,
  clearPromptVisible,
  activeDetailItem,
  errorMessage,
  todayPayload,
  listAnchorRef,
  page,
  total,
  totalPages,
  totalRecordCount,
  tomorrowCount,
  courseCards,
  visibleRecords,
  empty,
  smartReviewBadgeCount,
  selectedCategoryLabel,
  currentCourseLabel,
  openDetail,
  closeDetail,
  startSmartReview,
  closeReviewCompletePrompt,
  openClearPrompt,
  closeClearPrompt,
  openTodayList,
  exitSmartReview,
  goToPage,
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

function detailSourceClass(item: ReviewDisplayItem) {
  if (item.sourceType === 'wrong_sentence' || item.sourceType === 'wrong_word') return 'is-wrong';
  if (item.sourceType === 'fav_sentence') return 'is-sentence-favorite';
  return 'is-word-favorite';
}
</script>

<template>
  <WebShell active-menu="review">
    <div class="review-page mx-auto flex w-full max-w-[1180px] flex-col gap-5 pb-10">
      <header class="review-page-heading">
        <div>
          <h1>复习本</h1>
          <p>把容易忘的内容，在最合适的时间重新记住。</p>
        </div>
      </header>

      <ReviewBookSummaryPanel
        :total-record-count="totalRecordCount"
        :today-done-count="todayPayload.summary.doneCount"
        :today-due-count="todayPayload.summary.dueCount"
        :tomorrow-count="tomorrowCount"
        :completion-rate="todayPayload.summary.completionRate"
        :smart-review-badge-count="smartReviewBadgeCount"
        :clearing="clearing"
        :can-clear="total > 0"
        @start="startSmartReview"
        @show-today-list="openTodayList"
        @clear="openClearPrompt"
      />

      <ReviewBookCourseStrip
        :cards="courseCards"
        :selected-course="selectedCourse"
        @select="setSelectedCourse"
      />

      <section ref="listAnchorRef" class="review-library-section">
        <ReviewBookFilterBar
          :category-options="categoryOptions"
          :selected-category="selectedCategory"
          :selected-category-label="selectedCategoryLabel"
          :current-course-label="currentCourseLabel"
          :visible-count="total"
          :smart-review-mode="smartReviewMode"
          :search-keyword="searchKeyword"
          @select-category="setSelectedCategory"
          @exit-smart-review="exitSmartReview"
          @update:searchKeyword="setSearchKeyword"
        />

        <ReviewBookRecordList
          :records="visibleRecords"
          :loading="loading"
          :error-message="errorMessage"
          :empty="empty"
          :archiving-id="archivingId"
          @open-detail="openDetail"
          @archive="archive"
        />

        <ReviewBookPagination
          :page="page"
          :total-pages="totalPages"
          @change="goToPage"
        />
      </section>
    </div>

    <teleport to="body">
      <div v-if="clearPromptVisible" class="modal modal-open z-[170]">
        <section class="modal-box review-clear-modal" role="dialog" aria-modal="true" aria-labelledby="review-clear-title">
          <div class="review-clear-icon">
            <Icon icon="solar:trash-bin-trash-bold-duotone" />
          </div>
          <div>
            <h2 id="review-clear-title">确认清空当前筛选？</h2>
            <p>
              将移除当前筛选下的 <strong>{{ total }}</strong> 条复习记录。清空后，这些内容将不再出现在复习本，也不再参与智能复习。
            </p>
          </div>
          <div class="review-clear-note">
            <Icon icon="solar:info-circle-linear" />
            <span>不会删除原课程和练习记录，但复习本记录清空后不可撤销。</span>
          </div>
          <div class="review-clear-actions">
            <button type="button" class="btn btn-ghost rounded-xl normal-case" :disabled="clearing" @click="closeClearPrompt">
              取消
            </button>
            <button type="button" class="btn btn-error rounded-xl px-6 text-error-content normal-case" :disabled="clearing" @click="clearVisibleItems">
              <span v-if="clearing" class="loading loading-spinner loading-sm"></span>
              {{ clearing ? '正在清空' : `确认清空 ${total} 条` }}
            </button>
          </div>
        </section>
        <button type="button" class="modal-backdrop bg-base-content/25 backdrop-blur-[2px]" :disabled="clearing" @click="closeClearPrompt">
          关闭
        </button>
      </div>

      <div v-if="reviewCompletePromptVisible" class="modal modal-open z-[165]">
        <section
          class="modal-box review-complete-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-complete-title"
        >
          <div class="review-complete-icon">
            <Icon icon="solar:check-circle-bold-duotone" />
          </div>
          <h2 id="review-complete-title">今天的复习任务已经完成</h2>
          <p>今天安排的内容都复习完了，休息一下，明天再来继续巩固。</p>
          <button type="button" class="btn btn-primary min-h-11 rounded-xl px-7 normal-case" @click="closeReviewCompletePrompt">
            知道了
          </button>
        </section>
        <button type="button" class="modal-backdrop bg-base-content/25 backdrop-blur-[2px]" @click="closeReviewCompletePrompt">
          关闭
        </button>
      </div>

      <div v-if="activeDetailItem" class="modal modal-open z-[160]" @click.self="closeDetail">
        <div class="modal-box review-detail-modal">
          <div class="review-detail-header">
            <div class="min-w-0">
              <div class="review-detail-badges">
                <span class="review-detail-source-badge" :class="detailSourceClass(activeDetailItem)">
                  {{ activeDetailItem.sourceLabel }}
                </span>
                <span v-if="activeDetailItem.dueToday" class="review-detail-due-badge">今日待复习</span>
                <span class="review-detail-stage-badge">{{ activeDetailItem.memoryStageLabel }}</span>
              </div>
              <h2>{{ activeDetailItem.targetText }}</h2>
              <p>{{ activeDetailItem.targetMeaning || activeDetailItem.sentence?.chineseText || '暂无释义' }}</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm btn-circle shrink-0" aria-label="关闭详情" @click="closeDetail">
              <Icon icon="solar:close-circle-linear" class="text-xl" />
            </button>
          </div>

          <div class="review-detail-body">
            <section v-if="activeDetailItem.itemType === 'word' && activeDetailItem.sentence?.englishText" class="review-detail-example">
              <span>例句</span>
              <p>{{ activeDetailItem.sentence.englishText }}</p>
              <small v-if="activeDetailItem.sentence.chineseText">{{ activeDetailItem.sentence.chineseText }}</small>
            </section>

            <div class="review-detail-context">
              <section>
                <Icon icon="solar:book-bookmark-bold-duotone" class="text-primary" />
                <div><span>课程</span><strong>{{ activeDetailItem.courseTitle }}</strong><small>{{ activeDetailItem.chapterTitle }}</small></div>
              </section>
              <section>
                <Icon icon="solar:calendar-mark-bold-duotone" class="text-warning" />
                <div><span>下次复习</span><strong>{{ formatReviewDateTime(activeDetailItem.nextReviewAt) }}</strong><small>{{ activeDetailItem.memoryStageLabel }}阶段</small></div>
              </section>
            </div>

            <div class="review-detail-metrics">
              <div><span>复习次数</span><strong>{{ activeDetailItem.reviewCount }}</strong></div>
              <div><span>通过次数</span><strong class="text-success">{{ activeDetailItem.passCount }}</strong></div>
              <div><span>需巩固</span><strong class="text-warning">{{ activeDetailItem.failCount }}</strong></div>
            </div>
          </div>

        </div>
        <button type="button" class="modal-backdrop bg-base-content/25 backdrop-blur-[2px]" @click="closeDetail">关闭</button>
      </div>
    </teleport>
  </WebShell>
</template>

<style scoped>
.review-page {
  color: var(--color-base-content);
  padding-inline: clamp(0px, 1vw, 14px);
}

.review-page-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
}

.review-page-heading h1 {
  margin: 0;
  color: var(--color-base-content);
  font-size: 28px;
  font-weight: 900;
  letter-spacing: -0.04em;
}

.review-page-heading p {
  margin: 7px 0 0;
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 14px;
}

.review-library-section {
  scroll-margin-top: 16px;
}

.review-complete-modal {
  width: min(420px, calc(100vw - 28px));
  max-width: none;
  border: 1px solid color-mix(in srgb, var(--color-primary) 18%, var(--color-base-300));
  border-radius: 20px;
  background: var(--color-base-100);
  padding: 30px 28px 26px;
  color: var(--color-base-content);
  text-align: center;
  box-shadow: 0 28px 80px color-mix(in srgb, var(--color-base-content) 20%, transparent);
}

.review-clear-modal {
  width: min(480px, calc(100vw - 28px));
  max-width: none;
  border: 1px solid color-mix(in srgb, var(--color-error) 18%, var(--color-base-300));
  border-radius: 20px;
  background: var(--color-base-100);
  padding: 26px;
  color: var(--color-base-content);
  box-shadow: 0 28px 80px color-mix(in srgb, var(--color-base-content) 20%, transparent);
}

.review-clear-icon {
  display: grid;
  width: 54px;
  height: 54px;
  place-items: center;
  border-radius: 17px;
  background: color-mix(in srgb, var(--color-error) 11%, var(--color-base-100));
  color: var(--color-error);
  font-size: 29px;
}

.review-clear-modal h2 {
  margin: 18px 0 0;
  font-size: 22px;
  font-weight: 900;
  letter-spacing: -0.03em;
}

.review-clear-modal p {
  margin: 9px 0 0;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
  font-size: 14px;
  line-height: 1.75;
}

.review-clear-modal p strong {
  color: var(--color-error);
  font-weight: 900;
}

.review-clear-note {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-top: 18px;
  border-radius: 13px;
  background: color-mix(in srgb, var(--color-warning) 9%, var(--color-base-100));
  padding: 12px 13px;
  color: color-mix(in srgb, var(--color-base-content) 66%, transparent);
  font-size: 12px;
  line-height: 1.65;
}

.review-clear-note > svg {
  margin-top: 2px;
  flex: none;
  color: var(--color-warning);
  font-size: 17px;
}

.review-clear-actions {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 22px;
}

.review-complete-icon {
  display: grid;
  width: 64px;
  height: 64px;
  margin: 0 auto;
  place-items: center;
  border-radius: 20px;
  background: color-mix(in srgb, var(--color-success) 12%, var(--color-base-100));
  color: var(--color-success);
  font-size: 36px;
}

.review-complete-modal h2 {
  margin: 18px 0 0;
  font-size: 22px;
  font-weight: 900;
  letter-spacing: -0.03em;
}

.review-complete-modal p {
  margin: 9px auto 22px;
  color: color-mix(in srgb, var(--color-base-content) 55%, transparent);
  font-size: 14px;
  line-height: 1.7;
}

.review-detail-modal {
  width: min(720px, calc(100vw - 28px));
  max-width: none;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 10%, transparent);
  border-radius: 20px;
  background: var(--color-base-100);
  padding: 0;
  color: var(--color-base-content);
  box-shadow: 0 28px 80px color-mix(in srgb, var(--color-base-content) 20%, transparent);
}

.review-detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  border-bottom: 1px solid color-mix(in srgb, var(--color-base-content) 9%, transparent);
  padding: 22px 24px 20px;
}

.review-detail-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.review-detail-source-badge,
.review-detail-due-badge,
.review-detail-stage-badge {
  display: inline-flex;
  min-height: 24px;
  align-items: center;
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 850;
  line-height: 1;
}

.review-detail-source-badge.is-wrong {
  border-color: color-mix(in srgb, var(--color-error) 28%, transparent);
  background: color-mix(in srgb, var(--color-error) 10%, var(--color-base-100));
  color: color-mix(in srgb, var(--color-error) 72%, var(--color-base-content));
}

.review-detail-source-badge.is-sentence-favorite {
  border-color: color-mix(in srgb, var(--color-info) 28%, transparent);
  background: color-mix(in srgb, var(--color-info) 10%, var(--color-base-100));
  color: color-mix(in srgb, var(--color-info) 70%, var(--color-base-content));
}

.review-detail-source-badge.is-word-favorite {
  border-color: color-mix(in srgb, var(--color-secondary) 28%, transparent);
  background: color-mix(in srgb, var(--color-secondary) 10%, var(--color-base-100));
  color: color-mix(in srgb, var(--color-secondary) 70%, var(--color-base-content));
}

.review-detail-due-badge {
  border-color: color-mix(in srgb, var(--color-warning) 32%, transparent);
  background: color-mix(in srgb, var(--color-warning) 12%, var(--color-base-100));
  color: color-mix(in srgb, var(--color-warning) 72%, var(--color-base-content));
}

.review-detail-stage-badge {
  border-color: color-mix(in srgb, var(--color-base-content) 10%, transparent);
  background: color-mix(in srgb, var(--color-base-200) 72%, var(--color-base-100));
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
}

.review-detail-header h2 {
  margin: 14px 0 0;
  color: var(--color-base-content);
  font-size: clamp(23px, 4vw, 32px);
  font-weight: 900;
  letter-spacing: -0.035em;
  line-height: 1.2;
}

.review-detail-header p {
  margin: 8px 0 0;
  color: color-mix(in srgb, var(--color-base-content) 53%, transparent);
  font-size: 14px;
  line-height: 1.7;
}

.review-detail-body {
  display: grid;
  gap: 14px;
  padding: 20px 24px;
}

.review-detail-example {
  border-radius: 14px;
  background: color-mix(in srgb, var(--color-base-200) 66%, var(--color-base-100));
  padding: 15px 16px;
}

.review-detail-example span,
.review-detail-context span,
.review-detail-metrics span {
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
  font-size: 11px;
  font-weight: 800;
}

.review-detail-example p {
  margin: 7px 0 0;
  color: var(--color-base-content);
  font-size: 15px;
  font-style: italic;
  line-height: 1.7;
}

.review-detail-example small {
  display: block;
  margin-top: 5px;
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 12px;
}

.review-detail-context {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.review-detail-context > section {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
  border-radius: 14px;
  padding: 14px;
}

.review-detail-context > section > svg {
  margin-top: 2px;
  flex: none;
  font-size: 21px;
}

.review-detail-context strong {
  display: block;
  margin-top: 4px;
  color: var(--color-base-content);
  font-size: 13px;
  font-weight: 900;
}

.review-detail-context small {
  display: block;
  margin-top: 4px;
  color: color-mix(in srgb, var(--color-base-content) 43%, transparent);
  font-size: 11px;
}

.review-detail-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.review-detail-metrics > div {
  border-radius: 13px;
  background: color-mix(in srgb, var(--color-base-200) 62%, var(--color-base-100));
  padding: 13px 14px;
}

.review-detail-metrics strong {
  display: block;
  margin-top: 4px;
  color: var(--color-base-content);
  font-size: 22px;
  font-weight: 900;
}

@media (max-width: 620px) {
  .review-page-heading h1 {
    font-size: 24px;
  }

  .review-detail-header,
  .review-detail-body {
    padding-inline: 17px;
  }

  .review-detail-context,
  .review-detail-metrics {
    grid-template-columns: 1fr;
  }

}
</style>
