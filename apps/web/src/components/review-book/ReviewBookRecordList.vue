<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { formatReviewDateTime, type ReviewDisplayItem } from '../../composables/useReviewBook';

defineProps<{
  records: ReviewDisplayItem[];
  loading: boolean;
  errorMessage: string;
  empty: boolean;
  archivingId: number | null;
}>();

defineEmits<{
  openDetail: [item: ReviewDisplayItem];
  archive: [item: ReviewDisplayItem];
}>();

function sourceBadgeClass(item: ReviewDisplayItem) {
  if (item.sourceType === 'wrong_sentence' || item.sourceType === 'wrong_word') return 'is-wrong';
  if (item.sourceType === 'fav_sentence') return 'is-sentence-favorite';
  return 'is-word-favorite';
}

function accentClass(item: ReviewDisplayItem) {
  if (item.dueToday) return 'is-due';
  if (item.sourceType === 'fav_sentence' || item.sourceType === 'fav_word') return 'is-favorite';
  return 'is-standard';
}
</script>

<template>
  <section class="review-record-list">
    <div v-if="loading" class="review-state-card">
      <span class="loading loading-dots loading-lg text-primary"></span>
      <p>正在整理你的复习内容...</p>
    </div>

    <div v-else-if="errorMessage" class="review-state-card">
      <div role="alert" class="alert alert-error max-w-xl">
        <Icon icon="solar:danger-triangle-bold-duotone" />
        <span>{{ errorMessage }}</span>
      </div>
    </div>

    <div v-else-if="empty" class="review-state-card">
      <div class="review-empty-icon">
        <Icon icon="solar:notebook-bookmark-bold-duotone" />
      </div>
      <h2>当前筛选下还没有复习记录</h2>
      <p>继续练习、收藏内容，或切换课程和分类后再看看。</p>
    </div>

    <template v-else>
      <article v-for="item in records" :key="item.id" class="review-record">
        <span class="review-record-accent" :class="accentClass(item)"></span>

        <div class="review-record__content">
          <div class="review-record__badges">
            <span v-if="item.dueToday" class="review-due-badge">今日待复习</span>
            <span class="review-source-badge" :class="sourceBadgeClass(item)">{{ item.sourceLabel }}</span>
            <span class="review-memory-stage">{{ item.memoryStageLabel }}</span>
          </div>

          <div v-if="item.itemType === 'word'" class="review-record__target">
            <strong>{{ item.targetText }}</strong>
            <span v-if="item.targetMeaning">{{ item.targetMeaning }}</span>
          </div>
          <div v-else class="review-record__sentence">
            <strong>{{ item.targetText }}</strong>
            <span>{{ item.targetMeaning || item.sentence?.chineseText || '暂无释义' }}</span>
          </div>

          <p v-if="item.itemType === 'word' && item.sentence?.englishText" class="review-record__example">
            {{ item.sentence.englishText }}
          </p>

          <div class="review-record__meta">
            <span><Icon icon="solar:book-outline" />{{ item.courseTitle }}</span>
            <span><Icon icon="solar:sidebar-minimalistic-outline" />{{ item.chapterTitle }}</span>
            <span><Icon icon="solar:calendar-linear" />{{ formatReviewDateTime(item.nextReviewAt) }}</span>
            <span v-if="item.failCount"><Icon icon="solar:restart-linear" />需巩固 {{ item.failCount }} 次</span>
          </div>
        </div>

        <div class="review-record__actions">
          <button
            v-if="item.dueToday"
            type="button"
            class="btn btn-primary btn-sm rounded-lg normal-case"
            @click="$emit('openDetail', item)"
          >
            开始复习
          </button>
          <button
            v-else
            type="button"
            class="btn btn-ghost btn-sm rounded-lg border border-base-300 normal-case shadow-none"
            @click="$emit('openDetail', item)"
          >
            详情
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-square rounded-lg text-base-content/45 shadow-none hover:bg-error/10 hover:text-error"
            :disabled="archivingId === item.id"
            aria-label="移除复习记录"
            @click="$emit('archive', item)"
          >
            <span v-if="archivingId === item.id" class="loading loading-spinner loading-xs"></span>
            <Icon v-else icon="solar:trash-bin-trash-linear" class="text-lg" />
          </button>
        </div>
      </article>
    </template>
  </section>
</template>

<style scoped>
.review-record-list {
  display: grid;
  gap: 9px;
  margin-top: 12px;
}

.review-state-card {
  display: flex;
  min-height: 260px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 12px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 9%, transparent);
  border-radius: 16px;
  background: var(--color-base-100);
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  text-align: center;
}

.review-state-card h2 {
  margin: 5px 0 0;
  color: var(--color-base-content);
  font-size: 19px;
  font-weight: 900;
}

.review-state-card p {
  margin: 0;
  font-size: 13px;
}

.review-empty-icon {
  display: grid;
  width: 58px;
  height: 58px;
  place-items: center;
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-primary) 9%, var(--color-base-100));
  color: var(--color-primary);
  font-size: 28px;
}

.review-record {
  display: grid;
  grid-template-columns: 6px minmax(0, 1fr) auto;
  gap: 15px;
  align-items: center;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 9%, transparent);
  border-radius: 14px;
  background: var(--color-base-100);
  padding: 15px 16px;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease;
}

.review-record:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--color-primary) 20%, var(--color-base-300));
  box-shadow: 0 12px 25px color-mix(in srgb, var(--color-base-content) 5%, transparent);
}

.review-record-accent {
  width: 6px;
  height: 44px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-base-content) 16%, transparent);
}

.review-record-accent.is-due {
  background: #f59e0b;
}

.review-record-accent.is-favorite {
  background: var(--color-primary);
}

.review-record-accent.is-standard {
  background: #22a57a;
}

.review-record__content {
  min-width: 0;
}

.review-record__badges,
.review-record__meta,
.review-record__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.review-memory-stage {
  color: color-mix(in srgb, var(--color-base-content) 42%, transparent);
  font-size: 11px;
  font-weight: 700;
}

.review-due-badge,
.review-source-badge {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 850;
  line-height: 1;
}

.review-due-badge {
  border-color: color-mix(in srgb, var(--color-warning) 32%, transparent);
  color: color-mix(in srgb, var(--color-warning) 72%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-warning) 12%, var(--color-base-100));
}

.review-source-badge.is-wrong {
  border-color: color-mix(in srgb, var(--color-error) 28%, transparent);
  color: color-mix(in srgb, var(--color-error) 72%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-error) 10%, var(--color-base-100));
}

.review-source-badge.is-sentence-favorite {
  border-color: color-mix(in srgb, var(--color-info) 28%, transparent);
  color: color-mix(in srgb, var(--color-info) 70%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-info) 10%, var(--color-base-100));
}

.review-source-badge.is-word-favorite {
  border-color: color-mix(in srgb, var(--color-secondary) 28%, transparent);
  color: color-mix(in srgb, var(--color-secondary) 70%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-secondary) 10%, var(--color-base-100));
}

.review-record__target,
.review-record__sentence {
  display: flex;
  min-width: 0;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.review-record__target strong {
  color: var(--color-base-content);
  font-size: 21px;
  font-weight: 900;
}

.review-record__target span,
.review-record__sentence span {
  color: color-mix(in srgb, var(--color-base-content) 49%, transparent);
  font-size: 12px;
}

.review-record__sentence strong {
  color: var(--color-base-content);
  font-size: 14px;
  font-weight: 900;
}

.review-record__example {
  margin: 7px 0 0;
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
  font-size: 12px;
  font-style: italic;
}

.review-record__meta {
  margin-top: 9px;
  color: color-mix(in srgb, var(--color-base-content) 39%, transparent);
  font-size: 11px;
}

.review-record__meta span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.review-record__actions {
  justify-content: flex-end;
}

@media (max-width: 760px) {
  .review-record {
    grid-template-columns: 5px minmax(0, 1fr);
  }

  .review-record__actions {
    grid-column: 2;
    justify-content: flex-start;
  }
}
</style>
